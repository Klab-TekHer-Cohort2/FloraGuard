module.exports = ({ config }) => {
  const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  const usesCleartextTraffic = !apiBaseUrl || /^http:\/\//i.test(apiBaseUrl);

  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      ['expo-build-properties', { android: { usesCleartextTraffic } }],
    ],
  };
};
