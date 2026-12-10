# Bakery Application Backend — Monolithic Modular Architecture

Production-ready RESTful API backend for a Bakery Mobile Application built with Node.js, Express.js, and MongoDB.

## Features

- **Auth & Security**: JWT Authentication, Bcrypt Password Hashing, RBAC (User, Staff, Admin), Rate Limiting, Helmet, Input Validation with Joi.
- **Product Management**: Category filtering, price filtering, text search, pagination, stock management.
- **Orders**: Cart checkout, stock reduction, order status pipeline, order history.
- **Custom Cake Requests**: Custom cake submission, admin price quoting & approval lifecycle.
- **AI Bakery Cost Calculator**: Calculates ingredients, labor, overheads, profit margins, and suggested pricing.
- **Baking Courses**: Course listings, enrollments, lesson progress tracking.
- **File Uploads**: Modular storage support for local filesystem and Cloudinary.
- **Shop Owner onboarding**: Separate `/api/shop-owner` registration and login routes with pending approval status, plus Main Admin request review routes.
- **API Documentation**: Interactive Swagger UI (`/api-docs`).

## Directory Structure

```text
src/
├── app.js
├── server.js
├── config/
├── modules/
│   ├── shop-owner/
│   ├── auth/
│   ├── users/
│   ├── products/
│   ├── orders/
│   ├── customizations/
│   ├── calculator/
│   ├── courses/
│   └── uploads/
├── middlewares/
├── utils/
├── routes/
└── docs/
```

## Getting Started

### Prerequisites

- Node.js (v18+)
- MongoDB instance (local or MongoDB Atlas)

### Setup

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create `.env` file based on `.env.example`:
   ```bash
   cp .env.example .env
   ```
4. Start development server:
   ```bash
   npm run dev
   ```

### Running Tests

```bash
npm test
```

### API Documentation

Access Swagger UI documentation at:
`http://localhost:5000/api-docs`

### Shop Owner onboarding

Shop owners register through `POST /api/shop-owner/register` and sign in through `POST /api/shop-owner/login`. New accounts are assigned the `shop_owner` role and `pending` shop status by the server. Admin/staff request management is available at `/api/admin/shop-owners`; these routes use the existing admin/staff authorization.

After approval, shop owners manage products through `GET/POST /api/shop-owner/products`, `PUT/DELETE /api/shop-owner/products/:id`, and `PATCH /api/shop-owner/products/:id/visibility`. Product queries and mutations are constrained to the authenticated owner. Product ownership, discount, and visibility fields are additive; existing products without an owner remain main-admin products.

Shop owners can view their dashboard at `GET /api/shop-owner/dashboard`, their own order items at `GET /api/shop-owner/orders`, and date-filtered sales/best-seller reports at `GET /api/shop-owner/reports?from=YYYY-MM-DD&to=YYYY-MM-DD`. Item status changes use `PATCH /api/shop-owner/orders/:orderId/items/:itemId/status`; only the authenticated shop's item can be changed. Shared orders keep their existing overall status unless every item belongs to that same shop.

Owners can update their contact and shop details through `PUT /api/shop-owner/profile` (multipart form data; optional `logo` image, maximum 5 MB) and change their password through `PATCH /api/shop-owner/settings/password`. Both endpoints only update the authenticated shop-owner account. These features reuse the existing user and order collections.

Verified customers can submit one review per delivered product through `POST /api/products/:productId/reviews`; reviews are listed publicly at `GET /api/products/:productId/reviews`. The additive `Review` collection stores the product, customer, shop-owner snapshot, rating, comment, and owner reply. Shop owners can list only their own reviews at `GET /api/shop-owner/reviews` and reply through `PATCH /api/shop-owner/reviews/:reviewId/reply`.
