export const ticketTypeDefs = /* GraphQL */ `
  type VerifyTicketResponse {
    success: Boolean
    message: String
    ticketNumber: String
    customerName: String
  }

  type TicketResponse {
    ticketNumber: String
    customerName: String
    eventName: String
    venue: String
    qrCodeUrl: String
  }

  extend type Query {
    verifyTicket(ticketNumber: String!): VerifyTicketResponse
    getTicket(ticketNumber: String!): TicketResponse
  }
`;
