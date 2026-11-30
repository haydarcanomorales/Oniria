import { Alert } from 'react-native';
import {
  acceptNumerologyAiPrivacyNotice,
  hasAcceptedNumerologyAiPrivacyNotice,
} from './privacyRepository';

export const requestNumerologyAiConsent = async () => {
  if (await hasAcceptedNumerologyAiPrivacyNotice()) return true;

  return new Promise(resolve => {
    Alert.alert(
      'Amplía tu lectura con inteligencia artificial',
      'El nombre completo, la fecha y tus reflexiones se quedan cifrados en este teléfono. Nuestro servidor y el proveedor de IA recibirán solo los números ya calculados y el enfoque que elegiste para redactar una lectura general más conectada. Puedes continuar sin IA y conservar la carta completa, los ciclos diarios y la revisión semanal.',
      [
        {
          text: 'Continuar sin IA',
          style: 'cancel',
          onPress: () => resolve(false),
        },
        {
          text: 'Aceptar y ampliar',
          onPress: async () => {
            try {
              await acceptNumerologyAiPrivacyNotice();
              resolve(true);
            } catch (error) {
              resolve(false);
            }
          },
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
};

