import React, { useState } from 'react';
import {
  Image,
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppIcon from './AppIcon';

const ONBOARDING_IMAGE = require('../../assets/onboarding-hero-portrait.jpg');
const ONBOARDING_MARK = require('../../assets/icon.png');

const PAGES = [
  {
    eyebrow: 'CUÉNTANOS TU SUEÑO',
    icon: 'moon',
    title: 'Escríbelo antes de que se desvanezca.',
    text: 'Una escena, una persona o una sensación es suficiente para empezar una interpretación.',
  },
  {
    eyebrow: 'RECIBE OTRA MIRADA',
    icon: 'sparkles',
    title: 'Explora lo que podría significar para ti.',
    text: 'Lunentra conecta símbolos, emociones y contexto para ofrecerte una lectura orientativa, nunca una verdad absoluta.',
  },
  {
    eyebrow: 'OBSERVA CON EL TIEMPO',
    icon: 'chart',
    title: 'Cada interpretación completa tu panorama.',
    text: 'Tus lecturas quedan organizadas para que puedas volver y reconocer emociones, cambios y patrones personales.',
  },
];

export default function OnboardingScreen({ onFinish }) {
  const [pageIndex, setPageIndex] = useState(0);
  const page = PAGES[pageIndex];
  const isLastPage = pageIndex === PAGES.length - 1;

  const handleNext = () => {
    if (isLastPage) {
      onFinish();
      return;
    }

    setPageIndex(currentIndex => currentIndex + 1);
  };

  return (
    <ImageBackground
      source={ONBOARDING_IMAGE}
      resizeMode="cover"
      style={styles.background}
      imageStyle={styles.backgroundImage}
    >
      <StatusBar style="light" backgroundColor="#0B1320" />
      <LinearGradient
        colors={[
          'rgba(3, 9, 20, 0.24)',
          'rgba(3, 9, 20, 0.42)',
          'rgba(3, 9, 20, 0.76)',
        ]}
        locations={[0, 0.48, 1]}
        style={styles.scrim}
      />

      <SafeAreaView
        edges={['top', 'right', 'bottom', 'left']}
        style={styles.safeArea}
      >
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <Image source={ONBOARDING_MARK} style={styles.brandMark} />
            <Text style={styles.brandName}>Lunentra</Text>
          </View>
          {!isLastPage ? (
            <Pressable onPress={onFinish} hitSlop={8}>
              <Text style={styles.skipText}>Omitir</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.contentCard}>
          <View style={styles.iconContainer}>
            <AppIcon name={page.icon} size={24} color="#E0E7FF" />
          </View>
          <Text style={styles.eyebrow}>{page.eyebrow}</Text>
          <Text style={styles.title}>{page.title}</Text>
          <Text style={styles.body}>{page.text}</Text>

          <View style={styles.dotsRow}>
            {PAGES.map((item, index) => (
              <View
                key={item.eyebrow}
                style={[styles.dot, index === pageIndex && styles.dotActive]}
              />
            ))}
          </View>

          <Pressable style={styles.primaryButton} onPress={handleNext}>
            <Text style={styles.primaryButtonText}>
              {isLastPage ? 'Interpretar mi primer sueño' : 'Siguiente'}
            </Text>
            <AppIcon name="arrowRight" size={19} color="#111827" />
          </Pressable>
        </View>
      </SafeAreaView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: {
    backgroundColor: '#0B1320',
    flex: 1,
  },
  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingBottom: 26,
    paddingTop: 18,
  },
  backgroundImage: {
    opacity: 0.96,
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  brandRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  brandMark: {
    backgroundColor: '#fff',
    borderRadius: 8,
    height: 38,
    marginRight: 10,
    width: 38,
  },
  brandName: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
  },
  skipText: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '700',
  },
  contentCard: {
    alignSelf: 'center',
    backgroundColor: 'rgba(7, 17, 31, 0.9)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 18,
    borderWidth: 1,
    maxWidth: 520,
    padding: 22,
    width: '100%',
  },
  iconContainer: {
    alignItems: 'center',
    backgroundColor: 'rgba(79, 70, 229, 0.3)',
    borderRadius: 12,
    height: 48,
    justifyContent: 'center',
    marginBottom: 18,
    width: 48,
  },
  eyebrow: {
    color: '#A5B4FC',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  title: {
    color: '#fff',
    fontSize: 29,
    fontWeight: '800',
    lineHeight: 35,
  },
  body: {
    color: '#CBD5E1',
    fontSize: 15,
    lineHeight: 23,
    marginTop: 12,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 20,
    marginTop: 24,
  },
  dot: {
    backgroundColor: '#475569',
    borderRadius: 4,
    height: 7,
    width: 7,
  },
  dotActive: {
    backgroundColor: '#C7D2FE',
    width: 24,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    minHeight: 50,
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: '#111827',
    fontSize: 15,
    fontWeight: '800',
    marginRight: 8,
  },
});
