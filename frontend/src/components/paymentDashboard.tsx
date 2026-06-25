import React, { useEffect, useState, useCallback } from 'react';
import io, { Socket } from 'socket.io-client';
import axios from 'axios';

// Types for payment and gateway
type PaymentStatus = 'pending' | 'success' | 'failed' | 'refunded' | 'settled' | 'authorized';

interface Payment {
  id: string;
  amount: number;
  currency: string;
  gateway: string;
  customerId: string;
  customerEmail: string;
  customerName?: string;
  customerPhone?: string;
  status: PaymentStatus;
  gatewayPaymentId?: string;
  refundId?: string;
  refundAmount?: number;
  refundReason?: string;
  failureReason?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

interface GatewayConfig {
  name: string;
  enabled: boolean;
  config: Record<string, any>;
}

interface AdminUser {
  id: string;
  email: string;
  role: 'admin';
}

// WebSocket endpoint (should match backend)
const WS_URL = process.env.REACT_APP_WS_URL || '/ws/payment-status';

const API_BASE = process.env.REACT_APP_API_BASE || '';

/**
 * PaymentDashboard component for users and admins.
 * - Users: See their payments and real-time status updates.
 * - Admins: See all payments, filter, and manage gateway configs.
 */
const PaymentDashboard: React.FC<{ user: AdminUser | null }> = ({ user }) => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [gateways, setGateways] = useState<GatewayConfig[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [ws, setWs] = useState<Socket | null>(null);
  const [filter, setFilter] = useState<{ status?: string; gateway?: string }>({});
  const [error, setError] = useState<string | null>(null);

  // Fetch payments (admin: all, user: own)
  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const url = user?.role === 'admin'
        ? `${API_BASE}/admin/payments`
        : `${API_BASE}/payments`;
      const params: any = { ...filter };
      const res = await axios.get(url, {
        params,
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });
      setPayments(res.data.payments || res.data);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to load payments');
    }
    setLoading(false);
  }, [user, filter]);

  // Fetch gateways (admin only)
  const fetchGateways = useCallback(async () => {
    if (user?.role !== 'admin') return;
    try {
      const res = await axios.get(`${API_BASE}/admin/gateways`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });
      setGateways(res.data);
    } catch (err) {
      // Ignore for now
    }
  }, [user]);

  // WebSocket for real-time status updates
  useEffect(() => {
    const socket: Socket = io(WS_URL, {
      path: '/ws/payment-status',
      transports: ['websocket'],
      withCredentials: true,
    });
    setWs(socket);

    socket.on('connect', () => {
      // Subscribe to all payment IDs
      payments.forEach((p) => {
        socket.emit('subscribePaymentStatus', { paymentId: p.id });
      });
    });

    socket.on('paymentStatusUpdate', (data: { paymentId: string; status: PaymentStatus }) => {
      setPayments((prev) =>
        prev.map((p) =>
          p.id === data.paymentId ? { ...p, status: data.status } : p
        )
      );
      if (selectedPayment && selectedPayment.id === data.paymentId) {
        setSelectedPayment((prev) =>
          prev ? { ...prev, status: data.status } : prev
        );
      }
    });

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line
  }, [payments.length, selectedPayment?.id]);

  useEffect(() => {
    fetchPayments();
    fetchGateways();
    // eslint-disable-next-line
  }, [fetchPayments, fetchGateways]);

  // Admin: Update gateway config
  const handleGatewayConfigUpdate = async (gateway: string, updates: any) => {
    try {
      await axios.patch(`${API_BASE}/admin/gateways/${gateway}`, updates, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });
      fetchGateways();
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Failed to update gateway config');
    }
  };

  // Admin: Rotate gateway credentials
  const handleGatewayCredentialRotate = async (gateway: string, credentials: any) => {
    try {
      await axios.post(`${API_BASE}/admin/gateways/${gateway}/credentials`, { credentials }, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });
      fetchGateways();
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Failed to rotate credentials');
    }
  };

  // Payment selection
  const handleSelectPayment = (payment: Payment) => {
    setSelectedPayment(payment);
    if (ws) {
      ws.emit('subscribePaymentStatus', { paymentId: payment.id });
    }
  };

  // Payment filter
  const handleFilterChange = (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
    setFilter((prev) => ({
      ...prev,
      [e.target.name]: e.target.value || undefined,
    }));
  };

  return (
    <div className="payment-dashboard">
      <h2>Payment Dashboard</h2>
      {error && <div className="error">{error}</div>}

      <div className="filters">
        <label>
          Status:
          <select name="status" value={filter.status || ''} onChange={handleFilterChange}>
            <option value="">All</option>
            <option value="pending">Pending</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
            <option value="settled">Settled</option>
            <option value="authorized">Authorized</option>
          </select>
        </label>
        <label>
          Gateway:
          <input
            name="gateway"
            value={filter.gateway || ''}
            onChange={handleFilterChange}
            placeholder="e.g. razorpay"
          />
        </label>
        <button onClick={fetchPayments}>Apply</button>
      </div>

      {loading ? (
        <div>Loading payments...</div>
      ) : (
        <table className="payments-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Amount</th>
              <th>Currency</th>
              <th>Gateway</th>
              <th>Status</th>
              <th>Customer</th>
              <th>Created</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <td>{p.id}</td>
                <td>{p.amount}</td>
                <td>{p.currency}</td>
                <td>{p.gateway}</td>
                <td>
                  <span className={`status status-${p.status}`}>{p.status}</span>
                </td>
                <td>
                  {p.customerName || p.customerEmail}
                  <br />
                  <small>{p.customerPhone}</small>
                </td>
                <td>{new Date(p.createdAt).toLocaleString()}</td>
                <td>
                  <button onClick={() => handleSelectPayment(p)}>View</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {selectedPayment && (
        <div className="payment-details-modal">
          <h3>Payment Details</h3>
          <button onClick={() => setSelectedPayment(null)}>Close</button>
          <pre>{JSON.stringify(selectedPayment, null, 2)}</pre>
        </div>
      )}

      {user?.role === 'admin' && (
        <div className="admin-gateways">
          <h3>Payment Gateway Configuration</h3>
          <table className="gateways-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Enabled</th>
                <th>Config</th>
                <th>Rotate Credentials</th>
              </tr>
            </thead>
            <tbody>
              {gateways.map((g) => (
                <tr key={g.name}>
                  <td>{g.name}</td>
                  <td>{g.enabled ? 'Yes' : 'No'}</td>
                  <td>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.target as HTMLFormElement;
                        const updates: any = {};
                        Array.from(form.elements).forEach((el) => {
                          if ((el as HTMLInputElement).name) {
                            updates[(el as HTMLInputElement).name] = (el as HTMLInputElement).value;
                          }
                        });
                        handleGatewayConfigUpdate(g.name, updates);
                      }}
                    >
                      {Object.entries(g.config).map(([key, value]) =>
                        key === 'credentials' ? null : (
                          <div key={key}>
                            <label>
                              {key}:{' '}
                              <input
                                name={key}
                                defaultValue={value}
                                type="text"
                              />
                            </label>
                          </div>
                        )
                      )}
                      <button type="submit">Update</button>
                    </form>
                  </td>
                  <td>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const creds = (e.target as any).credentials.value;
                        handleGatewayCredentialRotate(g.name, creds);
                      }}
                    >
                      <input
                        name="credentials"
                        type="password"
                        placeholder="New credentials (JSON or string)"
                      />
                      <button type="submit">Rotate</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <style>{`
        .payment-dashboard { padding: 2rem; }
        .payments-table, .gateways-table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
        .payments-table th, .payments-table td, .gateways-table th, .gateways-table td { border: 1px solid #ccc; padding: 0.5rem; }
        .status { padding: 0.2rem 0.5rem; border-radius: 4px; }
        .status-success { background: #d4edda; color: #155724; }
        .status-failed { background: #f8d7da; color: #721c24; }
        .status-pending { background: #fff3cd; color: #856404; }
        .status-refunded { background: #d1ecf1; color: #0c5460; }
        .status-settled { background: #e2e3e5; color: #383d41; }
        .status-authorized { background: #cce5ff; color: #004085; }
        .payment-details-modal { background: #fff; border: 1px solid #ccc; padding: 1rem; margin-top: 1rem; }
        .admin-gateways { margin-top: 2rem; }
        .error { color: red; margin-bottom: 1rem; }
        .filters { margin-bottom: 1rem; }
        .filters label { margin-right: 1rem; }
      `}</style>
    </div>
  );
};

export default PaymentDashboard;