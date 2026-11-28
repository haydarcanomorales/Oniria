// src/components/RestoreAnswersButton.js
import React, { useContext } from 'react';
import { Alert, TouchableOpacity } from 'react-native';
import { GlobalContext } from '../GlobalContext';
import AppIcon from './AppIcon';
import { useAppTheme } from '../theme/ThemeContext';

export default function RestoreAnswersButton() {
  const { clearRespuestas } = useContext(GlobalContext);
  const { colors } = useAppTheme();

  const handlePress = () => {
    Alert.alert(
      '¿Borrar todas tus respuestas?',
      'No podrás recuperarlas después.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar todas',
          style: 'destructive',
          onPress: () => clearRespuestas(),
        },
      ]
    );
  };

  return (
    <TouchableOpacity
      accessibilityLabel="Borrar todas mis respuestas personales"
      accessibilityRole="button"
      onPress={handlePress}
      style={{ marginRight: 10, padding: 8 }}
    >
      <AppIcon name="eraser" size={22} color={colors.ink} />
    </TouchableOpacity>
  );
}
