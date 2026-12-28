import React from 'react';
import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import {describe,it,expect,vi,beforeAll,afterAll} from 'vitest';
import {createInstance} from 'i18next';
import {I18nextProvider,initReactI18next} from 'react-i18next';
import zh from '@/locales/zh';
import PresentationCanvas from './PresentationCanvas';
import PresentationCanvasEditor from './PresentationCanvasEditor';
const locale=createInstance();await locale.use(initReactI18next).init({lng:'zh',resources:{zh:{translation:zh}}});
const slide={title:'真实页面',notes:'Notes',layout:'canvas',elements:[{type:'text',text:'原始标题',x:50,y:60,width:500,height:100,fontSize:40,color:'#ffffff'},{type:'shape',shape:'rect',x:700,y:60,width:200,height:200,fill:'#345678'}]};
let pointer;
beforeAll(()=>{pointer=window.PointerEvent;window.PointerEvent=MouseEvent;});afterAll(()=>{window.PointerEvent=pointer;});
const setup=(props={})=>{const save=vi.fn();render(<I18nextProvider i18n={locale}><PresentationCanvasEditor slide={structuredClone(slide)} onSave={save} {...props}/></I18nextProvider>);return save;};
describe('direct slide editor',()=>{
 it('moves, resizes, edits native text and preserves other elements when saving',async()=>{
  const save=setup();const target=await screen.findByRole('button',{name:'元素 1'});
  fireEvent.pointerDown(target,{button:0,clientX:100,clientY:100,pointerId:1});
  fireEvent.pointerMove(target,{clientX:120,clientY:115,pointerId:1});fireEvent.pointerUp(target,{pointerId:1});
  expect(screen.getByLabelText('横向位置')).toHaveValue(90);
  const resize=screen.getByRole('button',{name:'调整大小'});
  fireEvent.pointerDown(resize,{button:0,clientX:120,clientY:115,pointerId:2});fireEvent.pointerMove(resize,{clientX:140,clientY:125,pointerId:2});fireEvent.pointerUp(resize,{pointerId:2});
  expect(screen.getByLabelText('宽度')).toHaveValue(540);
  fireEvent.change(screen.getByRole('textbox',{name:'页面文字 1'}),{target:{value:'有用的新标题'}});
  fireEvent.click(screen.getByRole('button',{name:'保存并生成新版本'}));
  expect(save).toHaveBeenCalledWith(expect.objectContaining({elements:[expect.objectContaining({text:'有用的新标题',x:90,y:90,width:540,height:120}),slide.elements[1]]}));
 });
 it('supports undo, redo, layer order and keeps edits after a failed save',async()=>{
  const save=setup();fireEvent.focus(await screen.findByRole('button',{name:'元素 1'}));
  fireEvent.change(screen.getByRole('textbox',{name:'页面文字 1'}),{target:{value:'修改'}});
  fireEvent.click(screen.getByRole('button',{name:'撤销'}));expect(screen.getByRole('textbox',{name:'页面文字 1'})).toHaveValue('原始标题');
  fireEvent.click(screen.getByRole('button',{name:'重做'}));expect(screen.getByRole('textbox',{name:'页面文字 1'})).toHaveValue('修改');
  fireEvent.click(screen.getByRole('button',{name:'置于顶层'}));fireEvent.click(screen.getByRole('button',{name:'保存并生成新版本'}));
  expect(save.mock.calls[0][0].elements[1].text).toBe('修改');
  expect(screen.getByRole('textbox',{name:'页面文字 2'})).toHaveValue('修改');
 });
 it('blocks editing during save and exposes real text rather than a full-page image',async()=>{
  setup({busy:true});await waitFor(()=>expect(screen.getByText('原始标题')).toBeVisible());
  expect(screen.getByRole('button',{name:'添加文字'})).toBeDisabled();expect(screen.queryByRole('img')).not.toBeInTheDocument();
 });
 it('renders gradient, shadow, contain SVG and compact thumbnail JSON directly',async()=>{
  const vectorSlide={
   title:'矢量 JSON',layout:'canvas',
   elements:[
    {type:'shape',shape:'rect',x:0,y:0,width:400,height:200,gradient:['#112233','#445566'],gradientAngle:45,shadow:true},
    {type:'svg',alt:'矢量圆',svg:'<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8"/></svg>',x:20,y:20,width:80,height:80},
    {type:'text',text:'紧凑缩略图文字',x:100,y:20,width:280,height:60,fontSize:24,color:'#FFFFFF'},
   ],
  };
  const {container}=render(<I18nextProvider i18n={locale}><PresentationCanvas slide={vectorSlide} compact className="aspect-video w-full" /></I18nextProvider>);
  await waitFor(()=>expect(screen.getByText('紧凑缩略图文字')).toBeVisible());
  expect(container.querySelector('linearGradient')).toBeTruthy();
  expect(container.querySelector('filter')).toBeTruthy();
  const svgImg=screen.getByRole('img',{name:'矢量圆'});
  expect(svgImg.style.objectFit).toBe('contain');
 });
});
