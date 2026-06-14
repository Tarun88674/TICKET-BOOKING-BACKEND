import {
  getEventsService,
} from "../services/event.service";

export const Query = {
  healthCheck: async () => {
    return "Backend Running";
  },

  getEvents: async () => {
    return getEventsService();
  },
};