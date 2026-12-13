import { CardForm, type CardFormView } from '@stripe/stripe-react-native';
import { useStripe } from '@stripe/stripe-react-native';
import { forwardRef, useImperativeHandle } from 'react';
import { StyleSheet } from 'react-native';
import type {
  PaymentBillingDetails,
  ProfileCardFieldHandle,
  ProfileCardFieldProps,
} from './ProfileCardField.types';

const ProfileCardField = forwardRef<ProfileCardFieldHandle, ProfileCardFieldProps>(
  function ProfileCardField({ countryCode, onCompleteChange }, ref) {
    const { confirmSetupIntent } = useStripe();

    useImperativeHandle(ref, () => ({
      async confirmSetupIntent(clientSecret: string, billingDetails: PaymentBillingDetails) {
        const { setupIntent, error } = await confirmSetupIntent(clientSecret, {
          paymentMethodType: 'Card',
          paymentMethodData: { billingDetails },
        });
        return {
          succeeded: setupIntent?.status === 'Succeeded',
          error: error?.message,
        };
      },
    }), [confirmSetupIntent]);

    return (
      <CardForm
        defaultValues={{ countryCode }}
        placeholders={{
          number: 'Card number',
          expiration: 'MM/YY',
          cvc: 'CVC',
          postalCode: 'Postal code',
        }}
        cardStyle={{
          backgroundColor: '#ffffff',
          borderColor: '#EEE8F5',
          borderRadius: 12,
          borderWidth: 1,
          textColor: '#292536',
          placeholderColor: '#756390',
        } as CardFormView.Styles}
        style={styles.cardField}
        onFormComplete={(card) => onCompleteChange(card.complete, card.postalCode)}
      />
    );
  },
);

export default ProfileCardField;

const styles = StyleSheet.create({
  cardField: {
    width: '100%',
    height: 230,
    marginTop: 10,
  },
});
