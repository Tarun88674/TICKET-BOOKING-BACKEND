import Ticket from "../../models/Ticket";
import Booking from "../../models/Booking";
import Event from "../../models/Event";

export const ticketResolvers = {
  Query: {
    verifyTicket: async (
      _: unknown,
      { ticketNumber }: { ticketNumber: string },
    ) => {
      const ticketModel = Ticket as any;
      console.log("verifyTicket resolver request", { ticketNumber });
      const ticket = await ticketModel.findOne({ ticketNumber });
      console.log("verifyTicket resolver lookup", {
        found: Boolean(ticket),
        ticketNumber,
      });

      if (!ticket) {
        return {
          success: false,
          message: "Invalid Ticket",
        };
      }

      if (ticket.scanned || ticket.checkedIn) {
        return {
          success: false,
          message: "Ticket Already Used",
          ticketNumber,
        };
      }

      const bookingModel = Booking as any;
      const booking = await bookingModel.findById(ticket.bookingId);

      ticket.scanned = true;
      ticket.checkedIn = true;
      ticket.scannedAt = new Date();
      ticket.checkedInAt = new Date();

      await ticket.save();

      return {
        success: true,
        message: "Entry Allowed",
        ticketNumber,
        customerName: booking?.customerName ?? null,
      };
    },

    getTicket: async (
      _: unknown,
      { ticketNumber }: { ticketNumber: string },
    ) => {
      const ticketModel = Ticket as any;
      console.log("getTicket resolver request", { ticketNumber });
      const ticket = await ticketModel.findOne({ ticketNumber });
      console.log("getTicket resolver lookup", {
        found: Boolean(ticket),
        ticketNumber,
      });

      if (!ticket) {
        throw new Error("Ticket not found");
      }

      const bookingModel = Booking as any;
      const eventModel = Event as any;
      const booking = await bookingModel.findById(ticket.bookingId);
      const eventDoc = await eventModel.findById(ticket.eventId);

      return {
        ticketNumber: ticket.ticketNumber,
        customerName: booking?.customerName ?? null,
        eventName: eventDoc?.title ?? null,
        venue: eventDoc?.venue ?? null,
        qrCodeUrl: ticket.qrCodeUrl,
      };
    },
  },
};
