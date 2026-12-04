/**
 * Feature 16: the configured mail transport.
 * The default transport records deliveries so tests can read them.
 * A deployment can replace it with setTransport.
 */
const delivered = [];

let transport = async (message) => {
  delivered.push(message);
};

export const deliver = (message) => transport(message);

export const deliveredEmails = () => delivered;

export const clearDelivered = () => {
  delivered.length = 0;
};

export const setTransport = (next) => {
  transport = next;
};
