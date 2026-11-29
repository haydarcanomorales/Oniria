import { Alert } from 'react-native';
import {
  acceptChineseHoroscopeAiPrivacyNotice,
  hasAcceptedChineseHoroscopeAiPrivacyNotice,
} from './privacyRepository';

export const requestChineseHoroscopeAiConsent = async () => {
  if (await hasAcceptedChineseHoroscopeAiPrivacyNotice()) return true;

  return new Promise(resolve => {
    Alert.alert(
      'Privacidad de tu carta china',
      'Tu fecha, la hora si la conoces y la convención elegida se enviarán a nuestro servidor para calcular la carta. El proveedor de IA recibirá solo la carta derivada, no tu fecha ni tu hora. Las lecturas se guardarán cifradas en este teléfono. Esta experiencia es cultural y simbólica, no una predicción.',
      [
        { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
        {
          text: 'Aceptar y continuar',
          onPress: async () => {
            try {
              await acceptChineseHoroscopeAiPrivacyNotice();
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
