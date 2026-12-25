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
import { ArrowRight } from "lucide-react-native";
import { toneColors, type Tone } from "@/src/components/ui/design-kit";
import { LanguageSwitcher } from "@/src/components/common/language-switcher";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

/** Two soft rings, a blue tile in the middle and two floating chips. */
function Illustration({
  slide,
  size,
}: {
  slide: OnboardingSlide;
  size: number;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const Icon = slide.Icon;
  const k = size / 300;
  const tile = 110 * k;
  const chipTones: Tone[] = ["success", "primary"];
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden>
      <View
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: size / 2, backgroundColor: colors.primaryContainer },
        ]}
      />
      <View
        style={{
          position: "absolute",
          top: 40 * k,
          left: 40 * k,
          right: 40 * k,
          bottom: 40 * k,
          borderRadius: size,
          backgroundColor: colors.secondaryContainer,
          borderWidth: 1,
          borderColor: "#CDE6F3",
        }}
      />
      <View
        style={[
          styles.tile,
          {
            left: (size - tile) / 2,
            top: (size - tile) / 2,
            width: tile,
            height: tile,
            borderRadius: 34 * k,
            backgroundColor: colors.primary,
            shadowColor: colors.primary,
          },
        ]}
      >
        <Icon size={54 * k} color={colors.onPrimary} strokeWidth={1.8} />
      </View>
      {slide.chips.map((chip, index) => {
        const ChipIcon = chip.Icon;
        const tone = toneColors(theme, chipTones[index]!);
        return (
          <View
            key={index}
            style={[
              styles.chip,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
              index === 0
                ? { left: -6, top: 46 * k }
                : { right: -10, bottom: 54 * k },
            ]}
          >
            <View style={[styles.chipIcon, { backgroundColor: tone.bg }]}>
              <ChipIcon size={16} color={tone.fg} />
            </View>
            <Text style={[styles.chipText, { color: colors.onSurface }]}>
              {chip.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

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

  const illustrationSize = Math.min(slideWidth - 56, 300);

  const renderSlide = ({ item }: ListRenderItemInfo<OnboardingSlide>) => (
    <View style={[styles.slide, { width: slideWidth }]}>
      <Illustration slide={item} size={illustrationSize} />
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

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.frame}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={[styles.logo, { backgroundColor: colors.primary }]}>
              <Text
                disableTranslation
                style={[styles.logoText, { color: colors.onPrimary }]}
              >
                B
              </Text>
            </View>
            <Text
              disableTranslation
              style={[styles.brand, { color: colors.primary }]}
            >
              BIQUEDIR
            </Text>
          </View>
          <View style={styles.headerActions}>
            <LanguageSwitcher />
            <Pressable
              accessibilityRole="button"
              onPress={finishOnboarding}
              style={styles.skipButton}
            >
              <Text
                style={[
                  styles.skipButtonLabel,
                  { color: colors.onSurfaceVariant },
                ]}
              >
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
                    width: index === currentIndex ? 26 : 8,
                    backgroundColor:
                      index === currentIndex ? colors.primary : "#C5D7E4",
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
            iconPosition="trailing"
            icon={({ color }: { color: string }) => (
              <ArrowRight size={18} color={color} />
            )}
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
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  logo: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  brand: {
    fontSize: scale(14),
    letterSpacing: 1.4,
    fontFamily: "PlusJakartaSansBold",
  },
  skipButton: {
    paddingHorizontal: 10,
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
    gap: 28,
    paddingHorizontal: 8,
  },
  tile: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    shadowOpacity: 0.35,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 16 },
    elevation: 10,
  },
  chip: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    shadowColor: "#17324D",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  chipIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  copy: {
    width: "100%",
    maxWidth: 380,
    alignItems: "center",
    gap: 10,
  },
  title: {
    fontSize: scale(22),
    lineHeight: scale(28),
    textAlign: "center",
    fontFamily: "PlusJakartaSansBold",
  },
  description: {
    fontSize: scale(13.5),
    lineHeight: scale(21),
    textAlign: "center",
  },
  footer: {
    paddingBottom: scale(20),
  },
  pagination: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginBottom: 22,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  nextButton: {
    marginBottom: 0,
    borderRadius: 14,
  },
  nextButtonContent: {
    height: 52,
  },
  nextButtonLabel: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
  },
});
