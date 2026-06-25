# Secure Payment Gateway Integration

## Overview

This project provides a secure, modular platform for integrating multiple payment gateway APIs (e.g., Razorpay, Paytm, Stripe) for seamless, PCI DSS and NPCI-compliant transaction processing. It supports payments, refunds, settlements, real-time status updates, and robust admin controls.

---

## Features

- Modular gateway adapters (add new providers easily)
- Secure credential management (Vault/AWS Secrets Manager)
- End-to-end encryption (AES-256-GCM at rest, TLS 1.2+ in transit)
- Real-time payment status updates (WebSocket/SSE)
- Role-based access control (RBAC) for admin and user features
- Centralized logging with sensitive data redaction
- Comprehensive error handling and notifications
- Automated and manual tests for all payment flows

---

## Architecture

- **Backend:** Node.js (TypeScript, Express), TypeORM (PostgreSQL)
- **Frontend:** React (TypeScript)
- **Real-time:** Socket.IO (WebSocket)
- **Security:** Vault/AWS Secrets Manager, Winston, JWT, NGINX (TLS)
- **Testing:** Jest, Supertest
- **Containerization:** Docker

---

## Setup

### Prerequisites

- Node.js v18+
- PostgreSQL 13+
- Docker (for containerized deployment)
- Vault or AWS Secrets Manager (for production credential management)

### Environment Variables

Create a `.env` file in the root directory:

```env
PORT=3000
DATABASE_URL=postgres://user:pass@localhost:5432/payments
JWT_SECRET=your_jwt_secret
ENCRYPTION_KEY=32_byte_random_string_for_aes_256_gcm
ALLOWED_ORIGINS=http://localhost:3000
```

> **Note:** `ENCRYPTION_KEY` must be exactly 32 bytes.

### Install Dependencies

```bash
npm install
```

### Database Migration

```bash
npm run typeorm migration:run
```

### Start Development Server

```bash
npm run dev
```

### Run Tests

```bash
npm test
```

---

## Integration Steps

### 1. Add a New Payment Gateway

- Implement a new provider in `src/integrations/gatewayProviders/yourprovider.provider.ts` following the `GatewayProvider` interface.
- Register the provider in `src/integrations/gatewayProviders/index.ts`.
- Add gateway configuration via the admin UI or API.

### 2. Secure Credential Management

- For production, configure Vault or AWS Secrets Manager.
- Use the provided `GatewayConfigManager` utility to fetch/store credentials securely.

### 3. Real-time Status Updates

- The backend emits status updates via WebSocket (`/ws/payment-status`).
- The frontend subscribes to payment IDs for instant UI updates.

---

## Developer Guide

### Backend

- **Controllers:** Handle HTTP requests (e.g., `paymentGateway.controller.ts`, `admin.controller.ts`)
- **Services:** Business logic and orchestration (`paymentGateway.service.ts`)
- **Integrations:** Modular gateway adapters (`src/integrations/gatewayProviders/`)
- **Models:** TypeORM entities (`src/models/payment.model.ts`)
- **Middleware:** Authentication/authorization (`src/middleware/auth.middleware.ts`)
- **Utils:** Encryption, logging, etc.

### Frontend

- **Dashboard:** `frontend/src/components/paymentDashboard.tsx`
- **Real-time:** Connects to WebSocket for status updates
- **Admin Controls:** Manage gateways, view all payments

### Testing

- Integration and load tests in `tests/integration/integration.test.ts`
- Use Jest and Supertest for backend, React Testing Library for frontend

---

## Security & Compliance

- **PCI DSS & NPCI:** End-to-end encryption, no sensitive data in logs/UI, RBAC, secure credential management
- **Logging:** All logs are redacted for sensitive data
- **Audit:** All admin actions and payment events are logged

See [`docs/securityReview.md`](docs/securityReview.md) for full details.

---

## API Documentation

- OpenAPI/Swagger docs available at `/api-docs` when the server is running.

---

## Contributing

1. Fork the repo
2. Create a feature branch
3. Write tests and documentation
4. Submit a pull request

---

## License

MIT License

---

## Contact

For questions or support, contact the maintainers or open an issue.