import pptIcon from '../assets/file-icons/ppt.svg';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import PresentationResultCard from './PresentationResultCard';
const { snapshot } = vi.hoisted(() => ({ snapshot: { data: null } }));
vi.mock('../hooks/useAgentPresentation', () => ({ default: () => ({ data: snapshot.data, error: false }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: key => key }) }));
afterEach(cleanup);
function Location() { return <output data-testid="location">{useLocation().search}</output>; }
it('shows a PPT icon instead of a first-slide cover and preserves preview and download', () => {
 const data = { id: 'a'.repeat(32), status: 'completed', version: 1, deck: { title: 'Roadmap', slides: [{}] }, files: { previews: [{ url: 'https://example.com/cover.png' }], pptx: { url: 'https://example.com/deck.pptx' } } };
 snapshot.data = data;
 const onOpen = vi.fn();
 const { container } = render(<MemoryRouter><PresentationResultCard result={data} onOpen={onOpen} /><Location /></MemoryRouter>);
 expect(screen.getByText('Roadmap')).toBeInTheDocument();
 expect(container.querySelector('img').getAttribute('src')).toBe(pptIcon);
 expect(container.querySelector('img[src="https://example.com/cover.png"]')).toBeNull();
 expect(container.querySelectorAll('img')).toHaveLength(1);
 expect(screen.getByRole('link', { name: 'presentation.download' })).toHaveAttribute('href', 'https://example.com/deck.pptx');
 fireEvent.click(screen.getByRole('button', { name: 'presentation.open' }));
 expect(onOpen).toHaveBeenCalledOnce();
 expect(screen.getByTestId('location')).toHaveTextContent(`presentation=${data.id}`);
});
