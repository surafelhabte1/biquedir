import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetScrollView,
  BottomSheetView,
  useBottomSheetSpringConfigs,
} from "@gorhom/bottom-sheet";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Keyboard,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from "react-native";
import { useTheme } from "react-native-paper";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { X } from "lucide-react-native";
import { ListRow } from "./list-row";

export type bottomSheetContainerStyleType = {
  header?: ViewStyle;
  body?: ViewStyle;
};

const SheetBody = ({
  title,
  content,
  children,
  footer,
  containerStyle,
  showCloseIcon,
  onClose,
  fillAvailableHeight,
}: {
  title?: React.ReactNode;
  content?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  containerStyle?: bottomSheetContainerStyleType;
  showCloseIcon?: boolean;
  onClose?: () => void;
  fillAvailableHeight?: boolean;
}) => {
  const { colors } = useTheme();

  return (
    // Keep this a plain View so dynamic sizing can measure the sheet body
    // without nested BottomSheetView layout reporting.
    <View
      style={[
        styles.sheetBody,
        fillAvailableHeight && styles.fillAvailableHeight,
        containerStyle?.body,
      ]}
    >
      <ListRow
        center={
          title ? (
            typeof title === "string" ? (
              <Text>{title}</Text>
            ) : (
              title
            )
          ) : undefined
        }
        right={
          showCloseIcon === true && (
            <TouchableOpacity
              onPress={onClose}
              style={{
                backgroundColor: colors.surfaceVariant,
                borderRadius: 50,
                padding: 5,
              }}
            >
              <X size={20} color={colors.inverseSurface} />
            </TouchableOpacity>
          )
        }
        containerStyle={
          StyleSheet.flatten([containerStyle?.header]) ?? undefined
        }
      />

      <View
        style={[
          styles.contentWrap,
          fillAvailableHeight && styles.fillAvailableHeight,
        ]}
      >
        {typeof content === "string" ? (
          <Text variant="bodyLarge" disableTranslation>
            {content}
          </Text>
        ) : (
          content
        )}

        {children}
      </View>
      {footer}
    </View>
  );
};

export const Index = () => {
  const storeProps = useBottomSheetStore((state) => state.bottomSheetProps);
  // closeBottomSheet() clears the content at the same moment it starts the
  // close. Keep rendering the last shown content while the sheet slides away,
  // otherwise auto-sizing re-measures the empty body and cancels the close,
  // leaving a blank sheet on screen.
  const lastShownProps = useRef(storeProps);
  if (storeProps.show) lastShownProps.current = storeProps;
  const props = storeProps.show
    ? storeProps
    : { ...lastShownProps.current, show: false };
  const close = useBottomSheetStore((state) => state.closeBottomSheet);

  const bottomSheetRef = useRef<BottomSheet>(null);

  // This is mounted globally (app/_layout.tsx) regardless of route, so
  // rendering <BottomSheet> unconditionally means its (supposedly closed)
  // container is present on every screen from first launch, including ones
  // that never open it - on some devices that shows up as a small sliver of
  // the sheet peeking up from the bottom. Skip mounting it at all until the
  // first time it's actually opened.
  const [hasOpened, setHasOpened] = useState(!!props?.show);
  const { colors } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const autoSize = props.fitToContents === true || props.snapPoints === "auto";
  const animationConfigs = useBottomSheetSpringConfigs({
    damping: 24,
    stiffness: 220,
    mass: 0.8,
    overshootClamping: true,
  });

  const snapPoints = useMemo(() => {
    if (props.snapPoints === "auto") return undefined;
    return props.snapPoints ?? (props.fitToContents ? undefined : ["40%"]);
  }, [props.fitToContents, props.snapPoints]);

  // Use the live store value: once closed from code, the kept-for-display
  // props must not fire the previous sheet's onClose a second time.
  const handleClose = useCallback(() => {
    storeProps.onClose?.();
    close();
  }, [storeProps, close]);

  const renderBackdrop = useCallback(
    (backdropProps: React.ComponentProps<typeof BottomSheetBackdrop>) => (
      <BottomSheetBackdrop
        {...backdropProps}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
      />
    ),
    [],
  );
  const sheetBody = (
    <SheetBody
      title={props.title}
      content={props.content}
      footer={props.footer}
      containerStyle={props.containerStyle}
      showCloseIcon={props?.showCloseIcon}
      onClose={() => bottomSheetRef.current?.close()}
      fillAvailableHeight={!autoSize && props.scrollableContent === false}
    >
      {props.children}
    </SheetBody>
  );

  useEffect(() => {
    if (props?.show === true) {
      setHasOpened(true);
      bottomSheetRef.current?.snapToIndex(0);
    } else {
      // An open keyboard re-snaps the sheet when it hides, cancelling the close.
      Keyboard.dismiss();
      bottomSheetRef.current?.close();
    }
  }, [props?.show]);

  if (!hasOpened && !props?.show) return null;

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill]}>
      <BottomSheet
        ref={bottomSheetRef}
        // Reactive rather than a hard-coded -1: since this now only mounts
        // once `hasOpened` flips true (one render after `show` first
        // becomes true - see above), the imperative snapToIndex(0) call
        // below would otherwise fire before `bottomSheetRef.current` exists
        // on that very first open, leaving it mounted but still closed.
        index={props.show ? 0 : -1}
        snapPoints={snapPoints}
        keyboardBehavior={props.keyboardBehavior ?? "interactive"}
        keyboardBlurBehavior="restore"
        android_keyboardInputMode="adjustResize"
        animationConfigs={animationConfigs}
        // @gorhom/bottom-sheet v5 defaults enableDynamicSizing to true, so
        // passing `undefined` here (whenever a caller only sets snapPoints)
        // silently leaves dynamic sizing on and fights the fixed snap point,
        // breaking BottomSheetScrollView's scrolling. Must be explicitly
        // false unless a caller opts into automatic sizing.
        enableDynamicSizing={autoSize}
        maxDynamicContentSize={autoSize ? windowHeight * 0.9 : undefined}
        enablePanDownToClose
        onClose={handleClose}
        backdropComponent={renderBackdrop}
        // A subtle grab handle signals the sheet can be swiped down.
        handleIndicatorStyle={{
          width: 36,
          height: 4,
          backgroundColor: colors.outline,
        }}
        backgroundStyle={{
          backgroundColor: colors.surface,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
        }}
      >
        {props.scrollableContent === false ? (
          <BottomSheetView style={!autoSize && styles.fillAvailableHeight}>
            {sheetBody}
          </BottomSheetView>
        ) : (
          <BottomSheetScrollView keyboardShouldPersistTaps="handled">
            {sheetBody}
          </BottomSheetScrollView>
        )}
      </BottomSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  sheetBody: {
    paddingTop: 12,
    paddingBottom: 18,
    gap: 12,
    // The sheet's backgroundStyle supplies the themed surface colour.
    backgroundColor: "transparent",
  },
  fillAvailableHeight: {
    flex: 1,
  },
  contentWrap: {
    gap: 8,
  },
});

export default Index;
