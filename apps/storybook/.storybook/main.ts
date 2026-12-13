import type { StorybookConfig } from "@storybook/react-vite";

export default {
  framework: { name: "@storybook/react-vite", options: {} },
  stories: ["../src/*.stories.tsx"],
  typescript: { reactDocgen: false },
  core: { disableTelemetry: true },
} satisfies StorybookConfig;
