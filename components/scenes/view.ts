// SPDX-License-Identifier: AGPL-3.0-or-later
// This file runs on the server too. The caller supplies the native controls
// or SVG primitives. Only the small screen layers subscribe to animation.
import {createElement, Fragment, type ReactNode} from 'react'
import type {Paint} from '../../lib/scene'

function layers(props, children: ReactNode[]) {
  const {kit,art} = props
  const add = (type, options, child?) => {
    children.push(createElement(type,{...options, key:children.length},child))
  }
  if (!kit.Img) return {
    ...kit,
    image(src:string, x=0, y=0, width=400, height=500) {
      add('image',{href:src,x,y,width,height,preserveAspectRatio:'xMidYMid slice'})
    },
    text(value:string,x:number,y:number,fill=props.ink,font='12px monospace') {
      add('text',{x,y,fill,style:{font}},value)
    },
    rect(x:number,y:number,width:number,height:number,fill:string) {
      add('rect',{x,y,width,height,fill})
    },
    circle(cx:number,cy:number,r:number,fill:string) { add('circle',{cx,cy,r,fill}) },
  }
  return {
    ...kit,
    image(name:string, x?:number, y?:number, w?:number, h?:number, style?) {
      if (!art?.layers?.[name]) throw Error('Missing scene image: '+name)
      add(kit.Img,{art,name,x,y,w,h,style})
    },
    knob(name:string, x:number, y:number, size=48, image?:string) {
      if (image && !art?.layers?.[image]) throw Error('Missing scene image: '+image)
      const style = {left:x-size/2, top:y-size/2}
      add(kit.Knob,{name,size,style},image ? ({t})=>createElement(kit.Img,
        {art,name:image,x:0,y:0,w:size,h:size,style:{transform:'rotate('+(270*t-135)+'deg)'}}) : undefined)
    },
    dial(name:string,x:number,y:number,size:number,options={}) {
      add(kit.Dial,{face:props,name,x,y,size,...options})
    },
    rail(name:string,x:number,y:number,length:number,cap:number[],options={}) {
      add(kit.Rail,{face:props,name,x,y,length,cap,...options})
    },
    detail(source:number[],dest:number[],style?) {
      add(kit.Detail,{face:props,source,dest,style})
    },
    label(text:string,rect:[number,number,number,number],style?) {
      add('span',{style:{...kit.rect(...rect),...style}},text)
    },
    fader(name:string,x:number,y:number,length:number,vertical=false) {
      add(kit.Fader,{name,length,vertical,style:{left:x,top:y}})
    },
    button(name:string,x:number,y:number,label=name) {
      add(kit.Switch,{name,label,style:{left:x,top:y,padding:'6px 10px',background:'#181818',color:'white'}},
        ({on})=>createElement('span',{style:{opacity:on?1:.6}},label))
    },
    xy(names:[string,string],rect:number[],label=names.join(' / ')) {
      add(kit.Surface,{face:props,rect,names,label,change:(x,y)=>({[names[0]]:x,[names[1]]:y})})
    },
    screen(rect:number[], paint:Paint, style?) {
      add(kit.Screen,{face:props,rect,style,paint})
    },
  }
}

// Keep a stable component type across code edits, preset changes and seeks.
// Reject malformed exports before mounting the face.
const views = new WeakMap()
export function sceneView(def) {
  if (def?.kind !== 'layout') throw Error('Expected a layout from scene({draw})')
  if (!views.has(def)) {
    function Scene(props) {
      const children: ReactNode[] = []
      const view = def.draw(layers(props,children), props)
      if (def.panel) return createElement(props.kit.Panel,{face:props},children,view)
      return createElement(Fragment,null,children,view)
    }
    Scene.size = def.size
    Scene.assets = def.assets
    views.set(def,Scene)
  }
  return views.get(def)
}
