import { Request, Response, NextFunction } from 'express';
import { PaymentGatewayService } from '../services/paymentGateway.service';
import { logger } from '../utils/logger';
import { decrypt } from '../utils/encryption.util';
import { Payment } from '../models/payment.model';

// Exported controller class for payment gateway operations
export class PaymentGatewayController {
  private paymentGatewayService: PaymentGatewayService;

  constructor() {
    this.paymentGatewayService = new PaymentGatewayService();
    // Bind methods to preserve 'this' context
    this.initiatePayment = this.initiatePayment.bind(this);
    this.refundPayment = this.refundPayment.bind(this);
    this.settlePayment = this.settlePayment.bind(this);
    this.getPaymentStatus = this.getPaymentStatus.bind(this);
  }

  /**
   * Initiate a new payment transaction.
   * Expects: { amount, currency, gateway, customer, metadata }
   */
  async initiatePayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { amount, currency, gateway, customer, metadata } = req.body;

      if (!amount || !currency || !gateway || !customer) {
        res.status(400).json({ error: 'Missing required payment fields.' });
        return;
      }

      // Initiate payment via service
      const paymentResult = await this.paymentGatewayService.initiatePayment({
        amount,
        currency,
        gateway,
        customer,
        metadata,
      });

      res.status(201).json(paymentResult);
    } catch (error) {
      logger.error('Failed to initiate payment', {
        error,
        requestId: req.headers['x-request-id'],
        userId: req.user?.id,
      });
      next(error);
    }
  }

  /**
   * Refund a payment transaction.
   * Expects: { paymentId, amount (optional), reason (optional) }
   */
  async refundPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { paymentId, amount, reason } = req.body;

      if (!paymentId) {
        res.status(400).json({ error: 'Missing paymentId for refund.' });
        return;
      }

      const refundResult = await this.paymentGatewayService.refundPayment({
        paymentId,
        amount,
        reason,
      });

      res.status(200).json(refundResult);
    } catch (error) {
      logger.error('Failed to process refund', {
        error,
        requestId: req.headers['x-request-id'],
        userId: req.user?.id,
      });
      next(error);
    }
  }

  /**
   * Settle a payment transaction (for gateways that require explicit settlement).
   * Expects: { paymentId }
   */
  async settlePayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { paymentId } = req.body;

      if (!paymentId) {
        res.status(400).json({ error: 'Missing paymentId for settlement.' });
        return;
      }

      const settlementResult = await this.paymentGatewayService.settlePayment(paymentId);

      res.status(200).json(settlementResult);
    } catch (error) {
      logger.error('Failed to settle payment', {
        error,
        requestId: req.headers['x-request-id'],
        userId: req.user?.id,
      });
      next(error);
    }
  }

  /**
   * Get status of a payment transaction.
   * Route param: /:paymentId/status
   */
  async getPaymentStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { paymentId } = req.params;

      if (!paymentId) {
        res.status(400).json({ error: 'Missing paymentId.' });
        return;
      }

      const statusResult = await this.paymentGatewayService.getPaymentStatus(paymentId);

      res.status(200).json(statusResult);
    } catch (error) {
      logger.error('Failed to fetch payment status', {
        error,
        requestId: req.headers['x-request-id'],
        userId: req.user?.id,
      });
      next(error);
    }
  }
}

// Export a singleton instance for use in routes
export const paymentGatewayController = new PaymentGatewayController();