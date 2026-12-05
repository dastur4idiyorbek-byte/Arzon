/**
 * ARZON ikonkalari: `@expo/vector-icons` Ionicons bilan bir xil API (name, size, color, style).
 * assets/ikonkalar da brendga moslab chizilgan rasm bo'lsa — o'sha (rangi tintColor bilan bo'yaladi),
 * bo'lmasa standart Ionicons. Shuning uchun fayllarda faqat import manzili almashadi.
 *
 * `juft` — tanlangan/tanlanmagan juftlik (masalan pastki menyu): ikkalasining rasmi bo'lmasa, aralash
 * ko'rinmasligi uchun ikkalasi ham standart ikonkada chiqadi.
 */
import React from "react";
import { Image, StyleProp, ImageStyle, TextStyle } from "react-native";
import { Ionicons as VektorIonicons } from "@expo/vector-icons";
import { IKONKALAR } from "./rasmManbalari";

type Nom = React.ComponentProps<typeof VektorIonicons>["name"];
type Props = Omit<React.ComponentProps<typeof VektorIonicons>, "name"> & { name: Nom; juft?: Nom };

function Ikonka({ name, size = 24, color = "#0F1115", style, juft, ...rest }: Props) {
  const manba = IKONKALAR[name as string];
  if (!manba || (juft && !IKONKALAR[juft as string])) {
    return <VektorIonicons name={name} size={size} color={color} style={style} {...rest} />;
  }
  return (
    <Image
      source={manba}
      accessibilityIgnoresInvertColors
      style={[{ width: size, height: size, tintColor: color as string }, style as StyleProp<ImageStyle & TextStyle> as StyleProp<ImageStyle>]}
      resizeMode="contain"
    />
  );
}

/** Ionicons o'rnini bosadi: `Ionicons.glyphMap` ham bor (turlar uchun). */
export const Ionicons = Object.assign(Ikonka, { glyphMap: VektorIonicons.glyphMap });
