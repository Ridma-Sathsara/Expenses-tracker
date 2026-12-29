/** Small iOS-style building blocks shared by every screen. */
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { Children, type ComponentProps, Fragment, isValidElement, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  Switch as RNSwitch,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  type TextInputProps,
  type TextProps,
  View,
} from 'react-native';
import { useTheme } from '../theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// iPhones use their own San Francisco font. Inter is the closest free match, embedded for Android (app.json).
const font = Platform.OS === 'android' ? { fontFamily: 'Inter' } : null;

export function Text({ style, ...props }: TextProps) {
  const t = useTheme();
  return <RNText {...props} style={[styles.body, { color: t.text }, font, style]} />;
}

export function TextInput({ style, ...props }: TextInputProps) {
  const t = useTheme();
  return <RNTextInput placeholderTextColor={t.placeholder} selectionColor={t.primary} {...props} style={[styles.input, { color: t.text }, font, style]} />;
}

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

/** White symbol on a coloured rounded square, like the icons in iOS Settings. */
export function IconTile({ name, color, size = 30 }: { name: IconName; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.24, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={name} size={size * 0.6} color="#FFFFFF" />
    </View>
  );
}

/** Large title, with an optional button on the right. */
export function NavBar({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.navBar}>
      <Text style={styles.largeTitle} accessibilityRole="header">
        {title}
      </Text>
      {right}
    </View>
  );
}

/** Inset grouped list section. Puts a hairline between its children. */
export function Group({
  header,
  footer,
  children,
  separatorInset = 16,
  inSheet = false,
}: {
  header?: string;
  footer?: ReactNode;
  children: ReactNode;
  separatorInset?: number;
  inSheet?: boolean;
}) {
  const t = useTheme();
  const items = Children.toArray(children);
  return (
    <View style={styles.group}>
      {header ? <Text style={[styles.groupHeader, { color: t.muted }]}>{header.toUpperCase()}</Text> : null}
      <View style={[styles.groupBody, { backgroundColor: inSheet ? t.sheetCard : t.card }]}>
        {items.map((child, i) => (
          <Fragment key={isValidElement(child) ? child.key : i}>
            {i > 0 ? <Separator inset={separatorInset} /> : null}
            {child}
          </Fragment>
        ))}
      </View>
      {footer ? <Text style={[styles.groupFooter, { color: t.muted }]}>{footer}</Text> : null}
    </View>
  );
}

export function Separator({ inset = 16 }: { inset?: number }) {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, marginLeft: inset, backgroundColor: t.border }} />;
}

type RowProps = {
  title: string;
  subtitle?: string;
  value?: string;
  titleColor?: string;
  valueColor?: string;
  icon?: ReactNode;
  /** Shown on the right, after `value`. */
  accessory?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
};

export function Row({ title, subtitle, value, titleColor, valueColor, icon, accessory, chevron, onPress }: RowProps) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: t.fill }]}
    >
      {icon}
      <View style={{ flex: 1 }}>
        <Text style={titleColor ? { color: titleColor } : null} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? <Text style={[styles.caption, { color: t.muted }]}>{subtitle}</Text> : null}
      </View>
      {value ? <Text style={[styles.value, { color: valueColor ?? t.muted }]}>{value}</Text> : null}
      {accessory}
      {chevron ? <Icon name="chevron-forward" size={18} color={t.placeholder} /> : null}
    </Pressable>
  );
}

/** Label on the left, text field on the right, as in iOS forms. */
export function FieldRow({ label, ...input }: { label: string } & TextInputProps) {
  return (
    <View style={styles.row}>
      <Text style={{ flexShrink: 0 }}>{label}</Text>
      <TextInput accessibilityLabel={label} {...input} style={[{ flex: 1, minWidth: 0, textAlign: 'right' }, input.style]} />
    </View>
  );
}

export function Switch({ value, onValueChange, label }: { value: boolean; onValueChange: (v: boolean) => void; label: string }) {
  const t = useTheme();
  return (
    <RNSwitch
      value={value}
      onValueChange={onValueChange}
      accessibilityLabel={label}
      trackColor={{ true: t.switchOn, false: t.fill }}
      thumbColor="#FFFFFF"
      ios_backgroundColor={t.fill}
    />
  );
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: readonly { id: T; label: string }[];
  /** No segment is highlighted when this matches none of the options. */
  value: T;
  onChange: (id: T) => void;
}) {
  const t = useTheme();
  return (
    <View style={[styles.segments, { backgroundColor: t.fill }]}>
      {options.map((o) => {
        const active = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => onChange(o.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.segment, active && [styles.segmentActive, { backgroundColor: t.segment }]]}
          >
            <Text style={{ fontSize: 14, fontWeight: active ? '600' : '500' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Button({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, { backgroundColor: t.primary, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}
    >
      <Text style={{ color: t.primaryText, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

/** Plain blue text button for navigation bars. */
export function TextButton({ title, onPress, bold }: { title: string; onPress: () => void; bold?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={12} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.4 : 1 })}>
      <Text style={{ color: t.primary, fontWeight: bold ? '600' : '400' }}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 17, letterSpacing: -0.3 },
  input: { fontSize: 17, letterSpacing: -0.3, padding: 0 },
  caption: { fontSize: 13, letterSpacing: -0.1, marginTop: 2 },
  value: { fontVariant: ['tabular-nums'] },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 8, minHeight: 58 },
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: -0.8 },
  group: { marginBottom: 24 },
  groupHeader: { fontSize: 13, letterSpacing: -0.1, marginLeft: 16, marginBottom: 7 },
  groupBody: { borderRadius: 12, overflow: 'hidden' },
  groupFooter: { fontSize: 13, lineHeight: 18, letterSpacing: -0.1, marginHorizontal: 16, marginTop: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingHorizontal: 16, paddingVertical: 10 },
  segments: { flexDirection: 'row', borderRadius: 9, padding: 2 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 7, minHeight: 32 },
  segmentActive: { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  button: { borderRadius: 14, minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
});
