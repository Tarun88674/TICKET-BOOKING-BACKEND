import twilio from "twilio";

const accountSid = "AC1a955dc9a4d93c0535a6f7deccca9742";
const authToken = "d3b551490c2de88562d919336f54a00d";
const fromNumber = "+15186174851";
const client = accountSid && authToken ? twilio(accountSid, authToken) : null;

function formatRecipientPhone(phone: string) {
  const trimmedPhone = phone.trim();

  if (trimmedPhone.startsWith("+")) {
    return trimmedPhone;
  }

  return `+91${trimmedPhone.replace(/\D/g, "")}`;
}

export async function sendTicketSMS(phone: string, ticketLink: string) {
  console.log("SMS service start", {
    phone,
    ticketLink,
    hasTwilioClient: Boolean(client),
    hasFromNumber: Boolean(fromNumber),
  });

  if (!client || !fromNumber || !phone) {
    return;
  }

  const message = `Booking confirmed! Your ticket: ${ticketLink}`;
  const to = formatRecipientPhone(phone);

  try {
    const response = await client.messages.create({
      body: message,
      from: fromNumber,
      to,
    });

    console.log("SMS service response", {
      sid: response.sid,
      status: response.status,
      to,
    });

    return response;
  } catch (error: any) {
    console.error("SMS service error", {
      message: error?.message,
      code: error?.code,
      status: error?.status,
    });
    throw error;
  }
}
