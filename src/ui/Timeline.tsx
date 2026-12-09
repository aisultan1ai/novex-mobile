import { StyleSheet, View } from 'react-native';

import { Pulse } from './brand';
import { Text } from './Text';
import { useColors } from './theme';
import { fonts, spacing } from './tokens';

export interface TimelineItem {
  key: string;
  title: string;
  meta?: string;
  /** Текущий шаг: синяя точка с волной, заголовок жирнее. */
  current?: boolean;
}

/**
 * Вертикальный таймлайн (макет F2, версия 2): текущий шаг — синяя точка с расходящейся волной,
 * прошлые — серые точки, между ними сплошная линия; заголовок 15, мета 13.
 */
export function Timeline({
  items,
  accessibilityLabel,
}: {
  items: TimelineItem[];
  accessibilityLabel?: string;
}) {
  const colors = useColors();

  return (
    <View accessibilityRole="list" accessibilityLabel={accessibilityLabel}>
      {items.map((item, index) => {
        const last = index === items.length - 1;
        return (
          <View
            key={item.key}
            style={styles.item}
            accessible
            accessibilityLabel={[item.title, item.meta].filter(Boolean).join(', ')}
          >
            <View style={styles.rail}>
              <View style={styles.node}>
                {item.current ? <Pulse size={16} color={colors.primaryGlow} /> : null}
                <View
                  style={
                    item.current
                      ? [styles.dotNow, { backgroundColor: colors.accent }]
                      : [styles.dot, { backgroundColor: colors.line }]
                  }
                />
              </View>
              {last ? null : <View style={[styles.line, { backgroundColor: colors.line }]} />}
            </View>
            <View style={[styles.body, last && styles.bodyLast]}>
              <Text
                style={[
                  styles.title,
                  { fontFamily: item.current ? fonts.extrabold : fonts.semibold },
                ]}
              >
                {item.title}
              </Text>
              {item.meta ? (
                <Text variant="label" tone="muted" style={styles.meta}>
                  {item.meta}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: 14 },
  rail: { width: 16, alignItems: 'center' },
  node: { width: 16, height: 16, marginTop: 2, alignItems: 'center', justifyContent: 'center' },
  dotNow: { width: 16, height: 16, borderRadius: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  line: { flex: 1, width: 2, marginVertical: spacing.xxs, borderRadius: 1 },
  body: { flex: 1, paddingBottom: 18 },
  bodyLast: { paddingBottom: 0 },
  title: { fontSize: 15, lineHeight: 20 },
  meta: { marginTop: 3 },
});
