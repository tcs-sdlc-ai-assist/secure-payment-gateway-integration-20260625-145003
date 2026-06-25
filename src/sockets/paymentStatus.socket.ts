import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { logger } from '../utils/logger';

// Map of paymentId to set of socket IDs for real-time updates
const paymentSubscriptions: Map<string, Set<string>> = new Map();

/**
 * Initializes the payment status WebSocket server.
 * @param httpServer - The HTTP server instance to attach to
 * @returns The initialized Socket.IO server
 */
export function initPaymentStatusSocket(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    path: '/ws/payment-status',
  });

  io.on('connection', (socket: Socket) => {
    logger.info('WebSocket client connected', { socketId: socket.id });

    // Client subscribes to updates for a paymentId
    socket.on('subscribePaymentStatus', (data: { paymentId: string }) => {
      const { paymentId } = data;
      if (!paymentId) return;

      if (!paymentSubscriptions.has(paymentId)) {
        paymentSubscriptions.set(paymentId, new Set());
      }
      paymentSubscriptions.get(paymentId)!.add(socket.id);
      logger.info('Client subscribed to payment status', { socketId: socket.id, paymentId });
    });

    // Client unsubscribes from updates for a paymentId
    socket.on('unsubscribePaymentStatus', (data: { paymentId: string }) => {
      const { paymentId } = data;
      if (!paymentId) return;

      if (paymentSubscriptions.has(paymentId)) {
        paymentSubscriptions.get(paymentId)!.delete(socket.id);
        if (paymentSubscriptions.get(paymentId)!.size === 0) {
          paymentSubscriptions.delete(paymentId);
        }
      }
      logger.info('Client unsubscribed from payment status', { socketId: socket.id, paymentId });
    });

    socket.on('disconnect', () => {
      // Remove socket from all subscriptions
      for (const [paymentId, sockets] of paymentSubscriptions.entries()) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          paymentSubscriptions.delete(paymentId);
        }
      }
      logger.info('WebSocket client disconnected', { socketId: socket.id });
    });
  });

  return io;
}

/**
 * Emits a payment status update to all subscribed clients.
 * @param io - The Socket.IO server instance
 * @param paymentId - The payment ID to emit update for
 * @param status - The new status (e.g., 'success', 'failed', etc.)
 * @param extra - Any extra data to send (e.g., amount, gateway, etc.)
 */
export function emitPaymentStatusUpdate(
  io: SocketIOServer,
  paymentId: string,
  status: string,
  extra?: Record<string, any>
): void {
  const sockets = paymentSubscriptions.get(paymentId);
  if (!sockets || sockets.size === 0) return;

  for (const socketId of sockets) {
    io.to(socketId).emit('paymentStatusUpdate', {
      paymentId,
      status,
      ...extra,
    });
  }
  logger.info('Emitted payment status update', { paymentId, status, extra });
}