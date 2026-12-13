export interface PaymentBillingDetails {
  name?: string;
  email?: string;
  phone?: string;
  address?: {
    line1?: string;
    city?: string;
    postalCode?: string;
    country?: string;
  };
}

export interface ProfileCardFieldHandle {
  confirmSetupIntent: (
    clientSecret: string,
    billingDetails: PaymentBillingDetails,
  ) => Promise<{ succeeded: boolean; error?: string }>;
}

export interface ProfileCardFieldProps {
  countryCode?: string;
  onCompleteChange: (complete: boolean, postalCode?: string) => void;
}
