import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { parseBoardDraft } from './boardDraft';
import useAgentQueryBootstrap from './useAgentQueryBootstrap';

const hash = obj => '#topic-board=' + encodeURIComponent(JSON.stringify(obj));
const board = {platform:'zhihu', observedAt:Date.now(), items:[{rank:2,title:'AI @test',url:'https://www.zhihu.com/question/123'}]};

it('imports a reviewed snapshot once without sending or leaving it in the address bar', () => {
    window.history.replaceState(null, '', '/app' + hash(board));
    const props = {setInput:vi.fn(), submitText:vi.fn(), t:k => k, toast:{error:vi.fn()}};
    const {rerender} = renderHook(() => useAgentQueryBootstrap(props));
    rerender();
    expect(props.setInput).toHaveBeenCalledTimes(1);
    const update = props.setInput.mock.calls[0][0];
    expect(update('')).toContain('AI ＠test');
    expect(update('existing')).toBe('existing');
    expect(window.location.hash).toBe('');
    expect(props.submitText).not.toHaveBeenCalled();
});

it('rejects stale, malformed and off-site evidence and drops non-public fields', () => {
    expect(parseBoardDraft(hash(board), board.observedAt + 1800001)).toBeNull();
    expect(parseBoardDraft('#topic-board=%')).toBeNull();
    expect(parseBoardDraft(hash({...board,items:[{...board.items[0],url:'https://example.org'}]}))).toBeNull();
    expect(parseBoardDraft(hash({...board,platform:'xiaohongshu'}))).not.toContain('https');
});
