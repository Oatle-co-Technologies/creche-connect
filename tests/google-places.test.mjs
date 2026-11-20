import {test} from 'node:test';
import assert from 'node:assert/strict';
import {searchGooglePlaces,safeGoogleUrl} from '../google-places.mjs';
test('missing key and invalid area never make paid requests',async()=>{
 const fail=()=>{throw Error('Unexpected network request');};
 assert.equal((await searchGooglePlaces('Pretoria',{fetchImpl:fail})).status,'not_configured');
 assert.equal((await searchGooglePlaces('',{key:'test',fetchImpl:fail})).status,'invalid_area');
});
test('minimal search request, exact duplicate links, attribution and closed exclusions',async()=>{
 let request;
 const places=[
 {id:'partner',displayName:{text:'Partner'},googleMapsUri:'https://maps.google.com/place/partner'},
 {id:'external',displayName:{text:'Outside crèche'},formattedAddress:'Pretoria',googleMapsUri:'https://maps.google.com/place/external',attributions:[{provider:'Provider',providerUri:'https://provider.example/'}]},
 {id:'external',displayName:{text:'Duplicate'},googleMapsUri:'https://maps.google.com/place/external'},
 {id:'closed',displayName:{text:'Closed'},businessStatus:'CLOSED_PERMANENTLY',googleMapsUri:'https://maps.google.com/place/closed'},
 {id:'unsafe',displayName:{text:'Unsafe link'},googleMapsUri:'javascript:alert(1)'}];
 const result=await searchGooglePlaces('Pretoria',{key:'test-only',linkedIds:new Set(['partner']),fetchImpl:async(url,options)=>{request={url,...options};return {ok:true,json:async()=>({places})};}});
 assert.equal(result.status,'ready');assert.equal(result.places.length,1);assert.equal(result.places[0].name,'Outside crèche');assert.equal(result.places[0].attributions[0].name,'Provider');
 assert.match(JSON.parse(request.body).textQuery,/Pretoria, South Africa/);assert.equal(JSON.parse(request.body).pageSize,10);
 assert.ok(!request.headers['X-Goog-FieldMask'].includes('rating'));assert.ok(!JSON.stringify(result).includes('test-only'));
 assert.equal(safeGoogleUrl('https://www.google.com.evil.example/'),null);
});
test('provider failures are contained without returning credentials or error bodies',async()=>{
 for(const status of [403,429,500]){const result=await searchGooglePlaces('Pretoria',{key:'secret-value',fetchImpl:async()=>({ok:false,status,json:()=>{throw Error('Must not read raw error');}})});assert.equal(result.status,status===429?'busy':'unavailable');assert.deepEqual(result.places,[]);}
 const result=await searchGooglePlaces('Pretoria',{key:'test',fetchImpl:async()=>{throw Error('network');}});assert.equal(result.status,'unavailable');
});
