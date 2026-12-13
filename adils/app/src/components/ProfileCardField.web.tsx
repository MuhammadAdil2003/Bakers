import {
  CardCvcElement,
  CardExpiryElement,
  CardNumberElement,
  Elements,
  useElements,
  useStripe,
} from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import { forwardRef, useImperativeHandle, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type {
  PaymentBillingDetails,
  ProfileCardFieldHandle,
  ProfileCardFieldProps,
} from './ProfileCardField.types';

const stripePromise = loadStripe(
  process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY || 'pk_test_fake_key_for_sandbox',
);

const elementOptions = {
  style: {
    base: {
      color: '#292536',
      fontFamily: 'Arial, sans-serif',
      fontSize: '14px',
      '::placeholder': { color: '#756390' },
    },
    invalid: { color: '#E5484D' },
  },
};

const StripeElementsCardForm = forwardRef<
  ProfileCardFieldHandle,
  Pick<ProfileCardFieldProps, 'onCompleteChange'>
>(function StripeElementsCardForm({ onCompleteChange }, ref) {
  const stripe = useStripe();
  const elements = useElements();
  const [numberComplete, setNumberComplete] = useState(false);
  const [expiryComplete, setExpiryComplete] = useState(false);
  const [cvcComplete, setCvcComplete] = useState(false);

  useImperativeHandle(ref, () => ({
    async confirmSetupIntent(clientSecret: string, billingDetails: PaymentBillingDetails) {
      if (!stripe || !elements) {
        return { succeeded: false, error: 'Secure card fields are still loading.' };
      }

      const { setupIntent, error } = await stripe.confirmSetup({
        elements,
        clientSecret,
        confirmParams: {
          payment_method_data: {
            billing_details: {
              name: billingDetails.name,
              email: billingDetails.email,
              phone: billingDetails.phone,
              address: {
                line1: billingDetails.address?.line1,
                city: billingDetails.address?.city,
                postal_code: billingDetails.address?.postalCode,
                country: billingDetails.address?.country,
              },
            },
          },
        },
        redirect: 'if_required',
      });

      return {
        succeeded: setupIntent?.status === 'succeeded',
        error: error?.message,
      };
    },
  }), [elements, stripe]);

  return (
    <View style={styles.form}>
      <Text style={styles.label}>Card number</Text>
      <View style={styles.element}>
        <CardNumberElement
          options={{ ...elementOptions, showIcon: true }}
          onChange={(event) => {
            setNumberComplete(event.complete);
            onCompleteChange(event.complete && expiryComplete && cvcComplete);
          }}
        />
      </View>
      <View style={styles.expiryRow}>
        <View style={styles.expiryColumn}>
          <Text style={styles.label}>Expiry date</Text>
          <View style={styles.element}>
            <CardExpiryElement
              options={elementOptions}
              onChange={(event) => {
                setExpiryComplete(event.complete);
                onCompleteChange(numberComplete && event.complete && cvcComplete);
              }}
            />
          </View>
        </View>
        <View style={styles.expiryColumn}>
          <Text style={styles.label}>CVC</Text>
          <View style={styles.element}>
            <CardCvcElement
              options={elementOptions}
              onChange={(event) => {
                setCvcComplete(event.complete);
                onCompleteChange(numberComplete && expiryComplete && event.complete);
              }}
            />
          </View>
        </View>
      </View>
    </View>
  );
});

const ProfileCardField = forwardRef<ProfileCardFieldHandle, ProfileCardFieldProps>(
  function ProfileCardField({ onCompleteChange }, ref) {
    return (
      <Elements stripe={stripePromise}>
        <StripeElementsCardForm ref={ref} onCompleteChange={onCompleteChange} />
      </Elements>
    );
  },
);

export default ProfileCardField;

const styles = StyleSheet.create({
  form: {
    marginTop: 10,
    gap: 8,
  },
  label: {
    color: '#292536',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 5,
  },
  element: {
    height: 46,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#EEE8F5',
    borderRadius: 10,
    paddingHorizontal: 10,
    backgroundColor: '#ffffff',
  },
  expiryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  expiryColumn: {
    flex: 1,
  },
});
