import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { onboardingSlides, type OnboardingSlide } from "@/constants/onboarding";
import { useTenantStore } from "@/src/store/tenant.store";
import { router } from "expo-router";
import { useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  type ListRenderItemInfo,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { LanguageSwitcher } from "@/src/components/common/language-switcher";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export default function Onboarding() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const slidesRef = useRef<FlatList<OnboardingSlide>>(null);
  const { width: windowWidth } = useWindowDimensions();
  const slideWidth = Math.min(windowWidth - 40, 480);
  const setSkipOnBoarding = useTenantStore((state) => state.setSkipOnBoarding);
  const { colors } = useTheme();
  const isLastSlide = currentIndex === onboardingSlides.length - 1;

  const finishOnboarding = () => {
    setSkipOnBoarding(true);
    router.replace("/(auth)/login");
  };

  const renderSlide = ({ item }: ListRenderItemInfo<OnboardingSlide>) => {
    const Icon = item.Icon;

    return (
      <View
        style={[
          styles.slide,
          {
            width: slideWidth,
            paddingHorizontal: scale(32),
            paddingVertical: scale(20),
          },
        ]}
      >
        <View
          style={[
            styles.illustration,
            { backgroundColor: colors.primaryContainer },
          ]}
        >
          <Icon size={scale(52)} color={colors.primary} strokeWidth={1.6} />
        </View>
        <View style={styles.copy}>
          <Text style={[styles.title, { color: colors.onSurface }]}>
            {item.title}
          </Text>
          <Text style={[styles.description, { color: colors.onSurfaceVariant }]}>
            {item.description}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.frame}>
        <View style={styles.header}>
          <Text
            disableTranslation
            style={[styles.brand, { color: colors.onSurface }]}
          >
            BIQUEDIR
          </Text>
          <View style={styles.headerActions}>
            <LanguageSwitcher />
            <Pressable
              accessibilityRole="button"
              onPress={finishOnboarding}
              style={styles.skipButton}
            >
              <Text style={[styles.skipButtonLabel, { color: colors.primary }]}>
                {translateKey(en.onboarding.skip)}
              </Text>
            </Pressable>
          </View>
        </View>

        <FlatList
          ref={slidesRef}
          data={onboardingSlides}
          renderItem={renderSlide}
          keyExtractor={(item) => item.id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          getItemLayout={(_, index) => ({
            length: slideWidth,
            offset: slideWidth * index,
            index,
          })}
          onMomentumScrollEnd={(event) => {
            const index = Math.round(
              event.nativeEvent.contentOffset.x / slideWidth,
            );
            setCurrentIndex(
              Math.max(0, Math.min(index, onboardingSlides.length - 1)),
            );
          }}
          style={styles.slides}
          contentContainerStyle={styles.slidesContent}
        />

        <View style={styles.footer}>
          <View style={styles.pagination} accessibilityElementsHidden>
            {onboardingSlides.map((slide, index) => (
              <View
                key={slide.id}
                style={[
                  styles.dot,
                  {
                    width: index === currentIndex ? scale(22) : scale(7),
                    backgroundColor:
                      index === currentIndex ? colors.primary : colors.outline,
                  },
                ]}
              />
            ))}
          </View>
          <Button
            title={
              isLastSlide
                ? translateKey(en.onboarding.getStarted)
                : translateKey(en.onboarding.next)
            }
            onPress={() => {
              if (isLastSlide) {
                finishOnboarding();
                return;
              }

              slidesRef.current?.scrollToIndex({
                index: currentIndex + 1,
                animated: true,
              });
            }}
            style={styles.nextButton}
            contentStyle={styles.nextButtonContent}
            labelStyle={styles.nextButtonLabel}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 20,
  },
  frame: {
    width: "100%",
    maxWidth: 480,
    flex: 1,
    alignSelf: "center",
  },
  header: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: {
    fontSize: scale(15),
    letterSpacing: 2,
    fontFamily: "PlusJakartaSansBold",
  },
  skipButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  skipButtonLabel: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  slides: {
    flex: 1,
  },
  slidesContent: {
    flexGrow: 1,
  },
  slide: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: scale(30),
  },
  illustration: {
    width: scale(144),
    height: scale(144),
    borderRadius: scale(40),
    alignItems: "center",
    justifyContent: "center",
  },
  copy: {
    width: "100%",
    maxWidth: 380,
    alignItems: "center",
    gap: scale(12),
  },
  title: {
    fontSize: scale(22),
    lineHeight: scale(30),
    textAlign: "center",
    fontFamily: "PlusJakartaSansSemiBold",
  },
  description: {
    fontSize: scale(14),
    lineHeight: scale(23),
    textAlign: "center",
  },
  footer: {
    paddingBottom: scale(16),
  },
  pagination: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: scale(7),
    marginBottom: scale(22),
  },
  dot: {
    height: scale(7),
    borderRadius: 999,
  },
  nextButton: {
    marginBottom: 0,
    borderRadius: 8,
  },
  nextButtonContent: {
    height: 48,
  },
  nextButtonLabel: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
