import React, { useState } from 'react';
import collageLayout from './collageLayout.js';
import { cropRect } from './core';
import { isVideo } from './media';

export function BoardThumbnail({candidate,index=4,cardDesign=false}){
 const [dimensions,setDimensions]=useState(null);
 const measure=event=>{const node=event.currentTarget;const w=node.naturalWidth||node.videoWidth,h=node.naturalHeight||node.videoHeight;if(w&&h)setDimensions({src:candidate.src,w,h});};
 let style={display:'block',position:'absolute',width:'100%',height:'100%',objectFit:'cover',maxWidth:'none',aspectRatio:'auto'};
 if(dimensions?.src===candidate.src){
  const {w,h}=dimensions,[x,y,cw,ch]=cardDesign?cropRect(w,h,candidate.zoom,candidate.x,candidate.y):collageLayout.cropForSlot(w,h,index,candidate.zoom,candidate.x,candidate.y);
  style={...style,objectFit:'fill',width:`${w/cw*100}%`,height:`${h/ch*100}%`,left:`${-x/cw*100}%`,top:`${-y/ch*100}%`};
 }
 return <span style={{display:'block',position:'relative',width:'100%',height:'100%',overflow:'hidden',background:'#fff'}}>{isVideo(candidate.src)?<video src={candidate.src} muted playsInline preload="metadata" onLoadedMetadata={measure} style={style}/>:<img src={candidate.src} alt="" loading="lazy" onLoad={measure} style={style}/>}</span>;
}
