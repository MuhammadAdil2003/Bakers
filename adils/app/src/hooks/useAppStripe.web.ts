export const useStripe = () => {
  return {
    initPaymentSheet: async () => {
      console.warn("Stripe Payment Sheet is not supported on Web in this React Native demo.");
      return { error: { message: "Stripe Payment Sheet not supported on web." } };
    },
    presentPaymentSheet: async () => {
      return { error: { message: "Stripe Payment Sheet not supported on web." } };
    }
  };
};
