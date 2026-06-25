import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Payment entity for storing payment transaction data.
 * Sensitive gateway response data is always encrypted.
 */
@Entity({ name: 'payments' })
@Index(['gateway', 'gatewayPaymentId'], { unique: true, where: '"gatewayPaymentId" IS NOT NULL' })
export class Payment {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount!: number;

  @Column({ type: 'varchar', length: 10 })
  currency!: string;

  @Column({ type: 'varchar', length: 32 })
  gateway!: string;

  @Column({ type: 'varchar', length: 128 })
  customerId!: string;

  @Column({ type: 'varchar', length: 128 })
  customerEmail!: string;

  @Column({ type: 'varchar', length: 128, nullable: true })
  customerName?: string;

  @Column({ type: 'varchar', length: 32, nullable: true })
  customerPhone?: string;

  @Column({ type: 'varchar', length: 32 })
  status!: string; // pending, success, failed, refunded, settled, authorized, etc.

  @Column({ type: 'varchar', length: 128, nullable: true })
  gatewayPaymentId?: string;

  @Column({ type: 'varchar', length: 128, nullable: true })
  refundId?: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  refundAmount?: number;

  @Column({ type: 'varchar', length: 256, nullable: true })
  refundReason?: string;

  @Column({ type: 'varchar', length: 256, nullable: true })
  failureReason?: string;

  @Column({ type: 'text', nullable: true })
  metadata?: string; // JSON stringified metadata

  @Column({ type: 'text', nullable: true })
  gatewayResponse?: string; // Encrypted JSON string

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}