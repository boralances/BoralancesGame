import React from 'react';
export default function dynamic(load,options={}){
 const Component=React.lazy(async()=>{const result=await load();return {default:result.default||result}});
 return props=>React.createElement(React.Suspense,{fallback:options.loading?React.createElement(options.loading):null},React.createElement(Component,props));
}