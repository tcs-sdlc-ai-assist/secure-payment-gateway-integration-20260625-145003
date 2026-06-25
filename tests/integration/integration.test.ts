import request from 'supertest';
import { createConnection, getConnection } from 'typeorm';
import { Server } from 'http';
import app from '../../src/app'; // Express app
import { Payment } from '../../src/models/payment.model';

let server: Server;
let agent: request.SuperTest<request.Test>;
let adminToken: string;
let userToken: string;

beforeAll(async () => {
  // Setup DB connection and Express app
  await createConnection();
  server = app.listen();
  agent = request.agent(server);

  // Create test users and get JWTs (assume /auth/login endpoint exists)
  const adminRes = await agent
    .post('/auth/login')
    .send({ email: 'admin@test.com', password: 'adminpass' });
  adminToken = adminRes.body.token;

  const userRes = await agent
    .post('/auth/login')
    .send({ email: 'user@test.com', password: 'userpass' });
  userToken = userRes.body.token;
});

afterAll(async () => {
  await getConnection().close();
  server.close();
});

describe('Payment Gateway Integration Flows', () => {
  let paymentId: string;

  it('should initiate a payment (Razorpay)', async () => {
    const res = await agent
      .post('/payments/initiate')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        amount: 1000,
        currency: 'INR',
        gateway: 'razorpay',
        customer: {
          id: 'user1',
          email: 'user1@example.com',
          name: 'Test User',
          phone: '9999999999',
        },
        metadata: { orderId: 'ORD123' },
      })
      .expect(201);

    expect(res.body).toHaveProperty('paymentId');
    expect(res.body).toHaveProperty('status');
    expect(res.body).toHaveProperty('gateway');
    expect(res.body.gateway).toBe('razorpay');
    paymentId = res.body.paymentId;
  });

  it('should get payment status (real-time)', async () => {
    const res = await agent
      .get(`/payments/${paymentId}/status`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    expect(res.body).toHaveProperty('paymentId', paymentId);
    expect(res.body).toHaveProperty('status');
  });

  it('should refund a payment', async () => {
    // Simulate payment success in DB for refund test
    const paymentRepo = getConnection().getRepository(Payment);
    await paymentRepo.update({ id: paymentId }, { status: 'success' });

    const res = await agent
      .post('/payments/refund')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        paymentId,
        amount: 1000,
        reason: 'Customer request',
      })
      .expect(200);

    expect(res.body).toHaveProperty('refundId');
    expect(res.body).toHaveProperty('status');
    expect(res.body.status).toMatch(/refunded|success/);
  });

  it('should allow admin to list all payments', async () => {
    const res = await agent
      .get('/admin/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body).toHaveProperty('payments');
    expect(Array.isArray(res.body.payments)).toBe(true);
  });

  it('should allow admin to update gateway config', async () => {
    const res = await agent
      .patch('/admin/gateways/razorpay')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ enabled: true })
      .expect(200);

    expect(res.body).toHaveProperty('message');
    expect(res.body.config).toHaveProperty('enabled', true);
  });

  it('should not allow user to access admin endpoints', async () => {
    await agent
      .get('/admin/payments')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);
  });

  it('should emit payment status update via WebSocket', (done) => {
    const io = require('socket.io-client');
    const socket = io('http://localhost:' + (server.address() as any).port, {
      path: '/ws/payment-status',
      transports: ['websocket'],
      forceNew: true,
    });

    socket.on('connect', () => {
      socket.emit('subscribePaymentStatus', { paymentId });
      // Simulate status update event
      setTimeout(async () => {
        const paymentRepo = getConnection().getRepository(Payment);
        await paymentRepo.update({ id: paymentId }, { status: 'success' });
        // The backend should emit the update; in real test, trigger via API or service
      }, 100);

      socket.on('paymentStatusUpdate', (data: any) => {
        expect(data).toHaveProperty('paymentId', paymentId);
        expect(data).toHaveProperty('status', 'success');
        socket.disconnect();
        done();
      });
    });
  });
});