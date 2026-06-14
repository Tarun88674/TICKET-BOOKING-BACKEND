export function generateTicketLink(ticketNumber: string) {
  const baseUrl = process.env.TICKET_PUBLIC_BASE_URL;

  if (baseUrl) {
    return `${baseUrl.replace(/\/$/, "")}/ticket/${ticketNumber}`;
  }

  return `/ticket/${ticketNumber}`;
}
