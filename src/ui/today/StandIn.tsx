import { StyleSheet, View } from 'react-native';

import { colors } from '../theme/tokens';
import type { Art } from './standInArt';

const LAYERS = [
  ['back', colors.standInBody],
  ['white', colors.text],
  ['pupil', colors.bg],
  ['front', colors.standInFront],
] as const;

/** The stand-in drawn `width` wide, its height following its own proportions. */
export function StandIn({ art, width }: { art: Art; width: number }) {
  const unit = width / art.nw;
  return (
    <View style={{ width, height: art.nh * unit }}>
      {LAYERS.map(([layer, color]) => (
        <View key={layer} style={StyleSheet.absoluteFill} testID={`stand-in-${layer}`}>
          {art[layer].map((shape, index) => (
            <View
              key={index}
              style={{
                position: 'absolute',
                left: shape.x * unit,
                top: shape.y * unit,
                width: shape.w * unit,
                height: shape.h * unit,
                borderRadius: shape.oval ? '50%' : 0,
                backgroundColor: color,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}
