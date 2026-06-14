export const bookingTypeDefs = /* GraphQL */ `
  type VerifyPaymentResponse {
    success: Boolean!
    message: String!
  }

  type PaymentStatusResponse {
    status: String!
  }

  type BookingByOrderIdResponse {
    id: ID!
    bookingNumber: String
    paymentId: String
    customerName: String
    phone: String
    email: String
    amount: Float
    quantity: Int
    status: String
  }

  extend type Mutation {
    verifyPayment(
      razorpayOrderId: String!
      razorpayPaymentId: String!
      razorpaySignature: String!
    ): VerifyPaymentResponse!
  }

  extend type Query {
    getPaymentStatus(razorpayOrderId: String!): PaymentStatusResponse!
    getBookingByOrderId(razorpayOrderId: String!): BookingByOrderIdResponse!
  }
`;
