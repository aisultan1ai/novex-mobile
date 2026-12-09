const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');

module.exports = defineConfig([
  expoConfig,
  eslintPluginPrettierRecommended,
  {
    ignores: ['dist/*', '.expo/*', 'src/api/schema.d.ts'],
  },
  {
    // Вес сборки: корень этих пакетов тянет всё содержимое (все иконки, все начертания).
    files: ['app/**/*.{ts,tsx}', 'src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'lucide-react-native',
              allowTypeImports: true,
              message: "Иконки — из '@/ui/icons' (добавьте туда новую строку).",
            },
          ],
          patterns: [
            {
              regex: '^@expo-google-fonts/[^/]+$',
              message: "Шрифт — по начертанию: '@expo-google-fonts/inter/400Regular'.",
            },
          ],
        },
      ],
    },
  },
  {
    // Правила ТЗ, раздел 4: экраны не ходят в fetch напрямую и не используют хекс-коды цветов.
    files: ['app/**/*.{ts,tsx}', 'src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Запросы — только через src/api и хуки из src/features.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]',
          message: 'Цвета — только из src/ui/tokens.ts.',
        },
      ],
    },
  },
]);
