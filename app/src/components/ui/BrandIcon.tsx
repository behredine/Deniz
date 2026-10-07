import React from 'react'
import standaloneUrl from '../../assets/brand/icon-standalone.svg'
import smallUrl from '../../assets/brand/icon-small.svg'
import monochromeUrl from '../../assets/brand/icon-monochrome.svg'

export type BrandIconVariant = 'standalone' | 'tile' | 'small' | 'monochrome'

export interface BrandIconProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  variant?: BrandIconVariant
  size?: number
  className?: string
}

export function BrandIcon({
  variant,
  size = 24,
  className = '',
  alt = 'Deniz icon',
  style,
  ...props
}: BrandIconProps) {
  // If variant is not explicitly provided, choose 'small' for icons <= 32px
  // and 'standalone' for larger sizes to preserve optical legibility.
  const resolvedVariant = variant ?? (size <= 32 ? 'small' : 'standalone')

  let src = standaloneUrl
  if (resolvedVariant === 'small') {
    src = smallUrl
  } else if (resolvedVariant === 'monochrome') {
    src = monochromeUrl
  }

  return (
    <img
      src={src}
      width={size}
      height={size}
      alt={alt}
      className={`shrink-0 select-none object-contain ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        ...style,
      }}
      draggable={false}
      {...props}
    />
  )
}
