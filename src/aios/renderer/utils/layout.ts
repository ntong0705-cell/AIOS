/**
 * AIOS Renderer Layout Utilities
 * Flex layout calculations for distributing space among children.
 */

import type { IVirtualNode } from '../../protocol/core';

export interface FlexLayoutResult {
  /** Calculated dimensions for each child */
  dimensions: Array<{ width: number; height: number }>;
  /** Total weight of all children */
  totalWeight: number;
}

/**
 * Calculate flex layout dimensions for children based on flexWeight.
 *
 * In a 30x20 grid, children with flexWeight are allocated space proportionally.
 * Children without flexWeight use their intrinsic size or equal distribution.
 */
export function calculateFlexLayout(
  children: IVirtualNode[],
  availableWidth: number,
  availableHeight: number,
  flexDirection: 'row' | 'column' = 'column'
): FlexLayoutResult {
  if (children.length === 0) {
    return { dimensions: [], totalWeight: 0 };
  }

  // Calculate total flex weight
  const totalWeight = children.reduce((sum, child) => sum + (child.flexWeight || 1), 0);

  // Calculate available space (accounting for borders if present)
  const availableSpace = flexDirection === 'row' ? availableWidth : availableHeight;

  // Calculate dimensions for each child
  const dimensions = children.map(child => {
    const weight = child.flexWeight || 1;
    const ratio = weight / totalWeight;
    const allocatedSpace = Math.floor(availableSpace * ratio);

    if (flexDirection === 'row') {
      return {
        width: Math.max(1, allocatedSpace),
        height: availableHeight,
      };
    } else {
      return {
        width: availableWidth,
        height: Math.max(1, allocatedSpace),
      };
    }
  });

  // Distribute any remaining space due to rounding
  const usedSpace = dimensions.reduce(
    (sum, dim) => sum + (flexDirection === 'row' ? dim.width : dim.height),
    0
  );
  const remainingSpace = availableSpace - usedSpace;

  if (remainingSpace > 0 && dimensions.length > 0) {
    // Add remaining space to the last child
    const lastIndex = dimensions.length - 1;
    if (flexDirection === 'row') {
      dimensions[lastIndex].width += remainingSpace;
    } else {
      dimensions[lastIndex].height += remainingSpace;
    }
  }

  return { dimensions, totalWeight };
}
