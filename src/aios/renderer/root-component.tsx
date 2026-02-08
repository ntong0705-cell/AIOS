/**
 * Root Component for AIOS Renderer
 *
 * Renders the entire UI state tree using Ink components.
 */

import React from 'react';
import { Box } from 'ink';
import type { IUIState, IBox, IText, IList, IInput } from '../protocol/core';
import { BoxComponent } from './box';
import { TextComponent } from './text';
import { ListComponent } from './list';
import { InputComponent } from './input';
import { RefIndexer } from './layout';
import type { RendererConfig } from './renderer-config';

interface RootComponentProps {
  state: IUIState;
  config: RendererConfig;
}

/**
 * Render a node based on its type.
 */
function renderNode(
  node: IUIState['root'],
  config: RendererConfig
): React.ReactElement {
  switch (node.type) {
    case 'box':
      return (
        <BoxComponent
          node={node as IBox}
          availableWidth={config.width}
          availableHeight={config.height}
          compact={config.compact}
        />
      );
    case 'text':
      return (
        <TextComponent
          node={node as IText}
          maxWidth={config.width}
          compact={config.compact}
        />
      );
    case 'list':
      return (
        <ListComponent
          node={node as IList}
          maxWidth={config.width}
          compact={config.compact}
        />
      );
    case 'input':
      return (
        <InputComponent
          node={node as IInput}
          maxWidth={config.width}
          compact={config.compact}
        />
      );
    default:
      return (
        <TextComponent
          node={{ type: 'text', props: { content: `[Error: Unknown root node type "${(node as any).type}"]`, color: 'red' } }}
          maxWidth={config.width}
          compact={config.compact}
        />
      );
  }
}

/**
 * Root component that renders the entire UI state tree.
 */
export function RootComponent({ state, config }: RootComponentProps): React.ReactElement {
  const { root } = state;

  // Process VDOM for automatic ref indexing
  const refIndexer = new RefIndexer();
  const processedRoot = refIndexer.process(root);

  return (
    <Box
      width={config.width}
      height={config.height}
      flexDirection="column"
    >
      {renderNode(processedRoot, config)}
    </Box>
  );
}
