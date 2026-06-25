import { Payment } from '../models/payment.model';
import { getRepository } from 'typeorm';
import { logger } from '../utils/logger';
import { encrypt, decrypt } from '../utils/encryption.util';
import { GatewayProvider, GatewayProviderFactory } from '../integrations/gatewayProviders';
import { v4 as uuidv4 } from 'uuid';

interface InitiatePaymentParams {
  amount: number;
  currency: string;
  gateway: string;
  customer: {
    id: string;
    email: string;
    name?: string;
    phone?: string;
  };
  metadata?: Record<string, any>;
}

interface RefundPaymentParams {
  paymentId: string;
  amount?: number;
  reason?: string;
}

export class PaymentGatewayService {
  private paymentRepo = getRepository(Payment);

  /**
   * Initiate a payment transaction through the selected gateway.
   * @param params Payment initiation parameters
   */
  async initiatePayment(params: InitiatePaymentParams): Promise<any> {
    const { amount, currency, gateway, customer, metadata } = params;
    const paymentId = uuidv4();

    // Create payment record with status 'pending'
    const payment = this.paymentRepo.create({
      id: paymentId,
      amount,
      currency,
      gateway,
      customerId: customer.id,
      customerEmail: customer.email,
      customerName: customer.name,
      customerPhone: customer.phone,
      status: 'pending',
      metadata,
    });

    await this.paymentRepo.save(payment);

    let gatewayProvider: GatewayProvider | null = null;
    try {
      // Get the gateway provider adapter
      gatewayProvider = GatewayProviderFactory.getProvider(gateway);

      // Initiate payment with the gateway
      const gatewayResponse = await gatewayProvider.initiatePayment({
        amount,
        currency,
        customer,
        metadata: {
          ...metadata,
          internalPaymentId: paymentId,
        },
      });

      // Update payment record with gateway reference and status
      payment.gatewayPaymentId = gatewayResponse.gatewayPaymentId;
      payment.status = gatewayResponse.status;
      payment.gatewayResponse = encrypt(gatewayResponse.rawResponse);

      await this.paymentRepo.save(payment);

      // Return sanitized response
      return {
        paymentId,
        status: payment.status,
        gateway: payment.gateway,
        gatewayPaymentId: payment.gatewayPaymentId,
        redirectUrl: gatewayResponse.redirectUrl,
      };
    } catch (error) {
      logger.error('Payment initiation failed', {
        error,
        gateway,
        paymentId,
      });
      payment.status = 'failed';
      payment.failureReason = error.message || 'Unknown error';
      await this.paymentRepo.save(payment);
      throw new Error('Payment initiation failed. Please try again or contact support.');
    }
  }

  /**
   * Refund a payment transaction.
   * @param params Refund parameters
   */
  async refundPayment(params: RefundPaymentParams): Promise<any> {
    const { paymentId, amount, reason } = params;
    const payment = await this.paymentRepo.findOne({ where: { id: paymentId } });

    if (!payment) {
      throw new Error('Payment not found.');
    }
    if (payment.status !== 'success' && payment.status !== 'settled') {
      throw new Error('Only successful or settled payments can be refunded.');
    }

    let gatewayProvider: GatewayProvider | null = null;
    try {
      gatewayProvider = GatewayProviderFactory.getProvider(payment.gateway);

      const refundResult = await gatewayProvider.refundPayment({
        gatewayPaymentId: payment.gatewayPaymentId,
        amount: amount || payment.amount,
        reason,
        metadata: {
          internalPaymentId: paymentId,
        },
      });

      // Update payment record with refund status
      payment.status = refundResult.status;
      payment.refundId = refundResult.refundId;
      payment.refundAmount = refundResult.amount;
      payment.refundReason = reason;
      payment.gatewayResponse = encrypt(refundResult.rawResponse);

      await this.paymentRepo.save(payment);

      return {
        paymentId,
        refundId: refundResult.refundId,
        status: refundResult.status,
        amount: refundResult.amount,
      };
    } catch (error) {
      logger.error('Refund failed', {
        error,
        paymentId,
        gateway: payment.gateway,
      });
      throw new Error('Refund failed. Please contact support.');
    }
  }

  /**
   * Settle a payment transaction (for gateways that require explicit settlement).
   * @param paymentId Payment ID to settle
   */
  async settlePayment(paymentId: string): Promise<any> {
    const payment = await this.paymentRepo.findOne({ where: { id: paymentId } });

    if (!payment) {
      throw new Error('Payment not found.');
    }
    if (payment.status !== 'authorized') {
      throw new Error('Only authorized payments can be settled.');
    }

    let gatewayProvider: GatewayProvider | null = null;
    try {
      gatewayProvider = GatewayProviderFactory.getProvider(payment.gateway);

      const settlementResult = await gatewayProvider.settlePayment({
        gatewayPaymentId: payment.gatewayPaymentId,
        amount: payment.amount,
        metadata: {
          internalPaymentId: paymentId,
        },
      });

      payment.status = settlementResult.status;
      payment.gatewayResponse = encrypt(settlementResult.rawResponse);

      await this.paymentRepo.save(payment);

      return {
        paymentId,
        status: settlementResult.status,
      };
    } catch (error) {
      logger.error('Settlement failed', {
        error,
        paymentId,
        gateway: payment.gateway,
      });
      throw new Error('Settlement failed. Please contact support.');
    }
  }

  /**
   * Get the status of a payment transaction.
   * @param paymentId Payment ID
   */
  async getPaymentStatus(paymentId: string): Promise<any> {
    const payment = await this.paymentRepo.findOne({ where: { id: paymentId } });

    if (!payment) {
      throw new Error('Payment not found.');
    }

    // Optionally, fetch real-time status from gateway if needed
    let gatewayProvider: GatewayProvider | null = null;
    try {
      gatewayProvider = GatewayProviderFactory.getProvider(payment.gateway);

      const statusResult = await gatewayProvider.getPaymentStatus({
        gatewayPaymentId: payment.gatewayPaymentId,
        metadata: {
          internalPaymentId: paymentId,
        },
      });

      // Update payment status if changed
      if (statusResult.status && statusResult.status !== payment.status) {
        payment.status = statusResult.status;
        payment.gatewayResponse = encrypt(statusResult.rawResponse);
        await this.paymentRepo.save(payment);
      }

      return {
        paymentId,
        status: payment.status,
        gateway: payment.gateway,
        gatewayPaymentId: payment.gatewayPaymentId,
        amount: payment.amount,
        currency: payment.currency,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
      };
    } catch (error) {
      logger.error('Failed to fetch payment status from gateway', {
        error,
        paymentId,
        gateway: payment.gateway,
      });
      // Fallback to DB status if gateway fails
      return {
        paymentId,
        status: payment.status,
        gateway: payment.gateway,
        gatewayPaymentId: payment.gatewayPaymentId,
        amount: payment.amount,
        currency: payment.currency,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
        warning: 'Could not fetch real-time status from gateway.',
      };
    }
  }
}