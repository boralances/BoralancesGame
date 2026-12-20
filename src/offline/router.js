import React from 'react';
export function usePathname(){return location.hash.slice(1).split('?')[0]||'/'}
export function useRouter(){return router}
const router={push(path){location.hash=path},replace(path){location.replace('#'+path)},back(){history.back()}};
export default function Link({href,prefetch,replace,scroll,...props}){
 return React.createElement('a',{...props,href:href.startsWith('/')?'#'+href:href})
}