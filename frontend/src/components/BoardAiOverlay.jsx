import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import useBoardAi from '../hooks/useBoardAi';
import BoardAIPromptBar from './BoardAIPromptBar';

const BoardAiOverlay = forwardRef(function BoardAiOverlay(
  {
    boardId,
    selectedCount = 0,
    canEdit = true,
    captureBoardForAi,
    onHighlightElements,
    onBoardStreamEvent,
    onPinToBoard,
    onDrawBoardDiagram,
    onPlaceSvgOnBoard,
  },
  ref
) {
  const inputRef = useRef(null);
  const ai = useBoardAi({
    boardId,
    selectedCount,
    captureBoardForAi,
    onHighlightElements,
    onBoardStreamEvent,
  });

  useImperativeHandle(
    ref,
    () => ({
      focusPrompt: () => {
        inputRef.current?.focus();
      },
      askSelection: (
        customPrompt = 'Explain the selected content on the board visually with a clear diagram.'
      ) => {
        ai.setScope('selection');
        ai.askAi(customPrompt, { forceScope: 'selection' });
      },
      askFocusedText: (text, meta = {}) => {
        ai.askFocusedText(text, meta);
      },
    }),
    [ai]
  );

  return (
    <BoardAIPromptBar
      ai={ai}
      selectedCount={selectedCount}
      canEdit={canEdit}
      inputRef={inputRef}
      onPinToBoard={onPinToBoard}
      onDrawBoardDiagram={onDrawBoardDiagram}
      onPlaceSvgOnBoard={onPlaceSvgOnBoard}
    />
  );
});

export default React.memo(BoardAiOverlay);
