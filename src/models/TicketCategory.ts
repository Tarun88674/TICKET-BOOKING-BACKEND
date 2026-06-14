import mongoose from "mongoose";

const TicketCategorySchema =
  new mongoose.Schema(
    {
      eventId: {
        type: String,
        required: true
      },

      name: {
        type: String,
        required: true
      },

      price: {
        type: Number,
        required: true
      },

      totalTickets: {
        type: Number,
        required: true
      },

      soldTickets: {
        type: Number,
        default: 0
      },

      status: {
        type: String,
        default: "ACTIVE"
      }
    },
    {
      timestamps: true
    }
  );

const TicketCategory =
  mongoose.models.TicketCategory ||
  mongoose.model(
    "TicketCategory",
    TicketCategorySchema
  );

export default TicketCategory;
