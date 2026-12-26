export type LogoVariant = 'default' | 'kawaii'

/** This app has one mark. Upstream's artwork for `kawaii` isn't ours to use. */
export function useLogoVariant(_allowVariants = true): LogoVariant {
  return 'default'
}
