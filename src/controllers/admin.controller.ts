import { Request, Response, NextFunction } from 'express';
import { getRepository } from 'typeorm';
import { Payment } from '../models/payment.model';
import { logger } from '../utils/logger';
import { encrypt, decrypt } from '../utils/encryption.util';

// Placeholder for secure credential management integration (e.g., Vault/AWS Secrets Manager)
import { GatewayConfigManager } from '../integrations/gatewayProviders/gatewayConfigManager';

// RBAC middleware should ensure only admins can access these endpoints

/**
 * AdminController provides endpoints for payment management and gateway configuration.
 */
export class AdminController {
  /**
   * List all payments with optional filters.
   */
  async listPayments(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { status, gateway, customerEmail, from, to, limit = 50, offset = 0 } = req.query;
      const paymentRepo = getRepository(Payment);

      const query = paymentRepo.createQueryBuilder('payment');

      if (status) query.andWhere('payment.status = :status', { status });
      if (gateway) query.andWhere('payment.gateway = :gateway', { gateway });
      if (customerEmail) query.andWhere('payment.customerEmail = :customerEmail', { customerEmail });
      if (from) query.andWhere('payment.createdAt >= :from', { from });
      if (to) query.andWhere('payment.createdAt <= :to', { to });

      query.orderBy('payment.createdAt', 'DESC')
        .skip(Number(offset))
        .take(Number(limit));

      const [payments, total] = await query.getManyAndCount();

      // Redact sensitive fields before sending to admin UI
      const sanitized = payments.map((p) => ({
        id: p.id,
        amount: p.amount,
        currency: p.currency,
        gateway: p.gateway,
        customerId: p.customerId,
        customerEmail: p.customerEmail,
        customerName: p.customerName,
        customerPhone: p.customerPhone,
        status: p.status,
        gatewayPaymentId: p.gatewayPaymentId,
        refundId: p.refundId,
        refundAmount: p.refundAmount,
        refundReason: p.refundReason,
        failureReason: p.failureReason,
        metadata: p.metadata ? JSON.parse(p.metadata) : undefined,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }));

      res.json({ total, payments: sanitized });
    } catch (error) {
      logger.error('Admin listPayments failed', { error, userId: req.user?.id });
      next(error);
    }
  }

  /**
   * Get details of a single payment.
   */
  async getPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { paymentId } = req.params;
      const paymentRepo = getRepository(Payment);

      const payment = await paymentRepo.findOne({ where: { id: paymentId } });
      if (!payment) {
        res.status(404).json({ error: 'Payment not found.' });
        return;
      }

      // Redact sensitive fields
      const sanitized = {
        id: payment.id,
        amount: payment.amount,
        currency: payment.currency,
        gateway: payment.gateway,
        customerId: payment.customerId,
        customerEmail: payment.customerEmail,
        customerName: payment.customerName,
        customerPhone: payment.customerPhone,
        status: payment.status,
        gatewayPaymentId: payment.gatewayPaymentId,
        refundId: payment.refundId,
        refundAmount: payment.refundAmount,
        refundReason: payment.refundReason,
        failureReason: payment.failureReason,
        metadata: payment.metadata ? JSON.parse(payment.metadata) : undefined,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
        // Optionally, decrypted gateway response for audit (never expose sensitive card data)
        gatewayResponse: payment.gatewayResponse ? '[ENCRYPTED]' : undefined,
      };

      res.json(sanitized);
    } catch (error) {
      logger.error('Admin getPayment failed', { error, userId: req.user?.id });
      next(error);
    }
  }

  /**
   * List all configured payment gateways (names and status only).
   */
  async listGateways(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const gateways = await GatewayConfigManager.listGateways();
      res.json(gateways);
    } catch (error) {
      logger.error('Admin listGateways failed', { error, userId: req.user?.id });
      next(error);
    }
  }

  /**
   * Get configuration for a specific gateway (redacted).
   */
  async getGatewayConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { gateway } = req.params;
      const config = await GatewayConfigManager.getGatewayConfig(gateway);

      if (!config) {
        res.status(404).json({ error: 'Gateway not found.' });
        return;
      }

      // Redact secrets before sending to admin UI
      const redacted = { ...config };
      if (redacted.credentials) {
        redacted.credentials = '[REDACTED]';
      }

      res.json(redacted);
    } catch (error) {
      logger.error('Admin getGatewayConfig failed', { error, userId: req.user?.id });
      next(error);
    }
  }

  /**
   * Update configuration for a specific gateway.
   * Only non-secret fields can be updated directly; secrets must go through secure manager.
   */
  async updateGatewayConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { gateway } = req.params;
      const updates = req.body;

      // Prevent direct update of credentials via API
      if ('credentials' in updates) {
        res.status(400).json({ error: 'Credentials must be updated via secure credential manager.' });
        return;
      }

      const updatedConfig = await GatewayConfigManager.updateGatewayConfig(gateway, updates);

      res.json({ message: 'Gateway configuration updated.', config: updatedConfig });
    } catch (error) {
      logger.error('Admin updateGatewayConfig failed', { error, userId: req.user?.id });
      next(error);
    }
  }

  /**
   * Rotate or update gateway credentials (secure operation).
   */
  async rotateGatewayCredentials(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { gateway } = req.params;
      const { credentials } = req.body;

      if (!credentials) {
        res.status(400).json({ error: 'Missing credentials.' });
        return;
      }

      await GatewayConfigManager.updateGatewayCredentials(gateway, credentials);

      res.json({ message: 'Gateway credentials updated securely.' });
    } catch (error) {
      logger.error('Admin rotateGatewayCredentials failed', { error, userId: req.user?.id });
      next(error);
    }
  }
}

// Export singleton instance for route usage
export const adminController = new AdminController();