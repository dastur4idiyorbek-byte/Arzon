import React, { useEffect, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Image, Alert, ActivityIndicator } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { api, API_URL, authHeader, xatoMatni } from "../api";
import { useAuth } from "../auth/AuthContext";
import { colors, radius, spacing, font, border } from "../theme";

type Tariff={id:number;turi:string;nomi:string;mahsulot_limiti:number|null;oylik_narx:number};
type Picked={uri:string;name:string;type:string};
type PlatformPay={id:number;turi:string;nomi:string;qiymat?:string|null;egasi?:string|null;qr_rasm_url?:string|null};

export default function BecomeSellerScreen({navigation,route}:any) {
 const {user}=useAuth();
 const sorovTuri: "yangi"|"yangilash"|"pro_otish" = route.params?.sorovTuri || "yangi";
 const initialKind: "magazin"|"kafe" = route.params?.dokonTuri === "kafe" ? "kafe" : "magazin";
 const [tariffs,setTariffs]=useState<Tariff[]>([]);
 const [platformPays,setPlatformPays]=useState<PlatformPay[]>([]);
 const [plan,setPlan]=useState<Tariff|null>(null);
 const [kind,setKind]=useState<"magazin"|"kafe">(initialKind);
 const [fish,setFish]=useState(user?.ism||""); const [tel,setTel]=useState(user?.tel||""); const [store,setStore]=useState(route.params?.dokonNomi||""); const [address,setAddress]=useState(route.params?.manzil||""); const [hours,setHours]=useState(route.params?.ishVaqti||"");
 const [passportFront,setPassportFront]=useState<Picked|null>(null); const [passportBack,setPassportBack]=useState<Picked|null>(null); const [selfie,setSelfie]=useState<Picked|null>(null); const [storePhoto,setStorePhoto]=useState<Picked|null>(null); const [receipt,setReceipt]=useState<Picked|null>(null);
 const [busy,setBusy]=useState(false);
 useEffect(()=>{api<Tariff[]>("/api/tariflar").then(r=>{if(r.ok&&Array.isArray(r.data)){setTariffs(r.data);const preferred=r.data.find((t:Tariff)=>t.turi===(route.params?.tarifTuri||"lite"));setPlan(preferred||r.data[0]||null);}});if(user)api<PlatformPay[]>("/api/platform/tolov-usullari").then(r=>{if(r.ok)setPlatformPays(r.data||[]);});},[user]);
 const available=tariffs.filter(t=>kind==="kafe"?t.turi==="kafe":t.turi==="lite"||t.turi==="pro");
 async function pick(setter:(v:Picked|null)=>void, square=false) {
   const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:ImagePicker.MediaTypeOptions.Images,quality:0.82,allowsEditing:square,aspect:square?[1,1]:undefined});
   if(!result.canceled&&result.assets[0]) {const a=result.assets[0];setter({uri:a.uri,name:a.fileName||"image.jpg",type:a.mimeType||"image/jpeg"});}
 }
 async function upload(file:Picked, privateFile:boolean) {
   const form=new FormData(); form.append("rasm",{uri:file.uri,name:file.name,type:file.type} as any);
   const response=await fetch(`${API_URL}/api/media/upload?maxfiy=${privateFile}`,{method:"POST",headers:authHeader(),body:form});
   const data=await response.json().catch(()=>null);
   if(!response.ok||!data?.url) throw new Error(data?.detail||"Rasm yuklanmadi.");
   return data.url as string;
 }
 async function submit(){
   if(!user){navigation.navigate("Login");return;}
   if(!plan||!fish.trim()||!tel.trim()||!store.trim()||!passportFront||!passportBack||!selfie||!receipt||(kind==="magazin"&&plan.turi==="pro"&&!storePhoto)||(kind==="kafe"&&!storePhoto)){
     Alert.alert("Ma’lumotlar yetarli emas","Ism-familiya, telefon, do‘kon nomi, tarif, pasportning ikki tomoni, pasport bilan selfi, do‘kon rasmi (Pro/Kafe) va to‘lov chekini kiriting.");return;
   }
   setBusy(true);
   try{
     const [front,back,face,logo]=await Promise.all([upload(passportFront,true),upload(passportBack,true),upload(selfie,true),storePhoto?upload(storePhoto,false):Promise.resolve(null)]);
     const created=await api<{id:number}>("/api/super-admin/seller-requests",{method:"POST",body:{
       sorov_turi:sorovTuri,tarif_id:plan.id,tarif_turi:plan.turi,dokon_turi:kind,fish:fish.trim(),tel:tel.trim(),dokon_nomi:store.trim(),
       manzil:address.trim()||null,ish_vaqti:hours.trim()||null,dokon_rasm_url:logo,pasport_oldi_url:front,pasport_orqa_url:back,selfi_pasport_url:face
     }});
     const requestId=created.data?.id;
     if(!created.ok||!requestId) throw new Error(xatoMatni(created.status,created.data));
     // The backend receipt endpoint expects a multipart field named "chek".
     const form=new FormData();form.append("chek",{uri:receipt.uri,name:receipt.name,type:receipt.type} as any);
     const res=await fetch(`${API_URL}/api/super-admin/seller-requests/${requestId}/chek`,{method:"POST",headers:authHeader(),body:form});
     if(!res.ok) throw new Error("Ariza yuborildi, ammo chekni biriktirishda xatolik yuz berdi.");
     Alert.alert("Ariza yuborildi","Arizangiz va to‘lov cheki ko‘rib chiqish uchun yuborildi.",[{text:"Yaxshi",onPress:()=>navigation.goBack()}]);
   }catch(e:any){Alert.alert("Yuborilmadi",e?.message||"Qayta urinib ko‘ring.");}
   finally{setBusy(false);}
 }
 if(!user)return <View style={styles.center}><Text style={styles.title}>Avval Telegram orqali kiring</Text><TouchableOpacity style={styles.primary} onPress={()=>navigation.navigate("Login")}><Text style={styles.primaryText}>Telegram bilan kirish</Text></TouchableOpacity></View>;
 return <ScrollView style={styles.page} contentContainerStyle={{padding:18,paddingBottom:40}}>
   <Text style={styles.title}>{sorovTuri==="yangilash"?"Obunani yangilash":sorovTuri==="pro_otish"?"Pro tarifga o‘tish":"ARZON’da sotuvchi bo‘ling"}</Text><Text style={styles.subtitle}>Tarifni tanlang va arizani yuboring. Shaxsni tasdiqlovchi hujjatlar maxfiy saqlanadi.</Text>
   <Text style={styles.label}>Faoliyat turi</Text><View style={styles.row}><Choice title="Do‘kon" active={kind==="magazin"} onPress={()=>{setKind("magazin");setPlan(null);}}/><Choice title="Kafe / restoran" active={kind==="kafe"} onPress={()=>{setKind("kafe");setPlan(null);}}/></View>
   <Text style={styles.label}>Obuna tarifi</Text>{available.map(t=><TouchableOpacity key={t.id} onPress={()=>setPlan(t)} style={[styles.tariff,plan?.id===t.id&&styles.tariffOn]}><View style={{flex:1}}><Text style={styles.tariffName}>{t.nomi}</Text><Text style={styles.muted}>{t.mahsulot_limiti?`${t.mahsulot_limiti} tagacha mahsulot`:"Cheklanmagan mahsulot"}</Text></View><Text style={styles.price}>{t.oylik_narx.toLocaleString("en-US")} so‘m</Text><Ionicons name={plan?.id===t.id?"radio-button-on":"radio-button-off"} color={colors.brand} size={20}/></TouchableOpacity>)}
   <Text style={styles.label}>Shaxsiy ma’lumotlar</Text><Field value={fish} set={setFish} placeholder="F.I.Sh."/><Field value={tel} set={setTel} placeholder="Telefon raqami" keyboard="phone-pad"/>
   <Text style={styles.label}>Do‘kon ma’lumotlari</Text><Field value={store} set={setStore} placeholder="Do‘kon / kafe nomi"/><Field value={address} set={setAddress} placeholder="Manzil (ixtiyoriy)"/><Field value={hours} set={setHours} placeholder="Ish vaqti (ixtiyoriy)"/>
   {(kind==="kafe"||plan?.turi==="pro")&&<PickButton title="Do‘konning kvadrat rasmi" file={storePhoto} onPress={()=>pick(setStorePhoto,true)}/>}
   <Text style={styles.label}>Shaxsni tasdiqlash</Text>
   <PickButton title="Pasport old tomoni" file={passportFront} onPress={()=>pick(setPassportFront)}/>
   <PickButton title="Pasport orqa tomoni" file={passportBack} onPress={()=>pick(setPassportBack)}/>
   <PickButton title="Pasport bilan selfi" file={selfie} onPress={()=>pick(setSelfie)}/>
   <Text style={styles.label}>Obuna to‘lovi</Text>
   {platformPays.length===0?<Text style={styles.muted}>Platforma to‘lov usullari hozircha ko‘rsatilmagan. Admin bilan bog‘laning.</Text>:platformPays.map(p=><View key={p.id} style={styles.payCard}><Text style={styles.tariffName}>{p.nomi}</Text>{!!p.qiymat&&<Text style={styles.price}>{p.qiymat}</Text>}{!!p.egasi&&<Text style={styles.muted}>{p.egasi}</Text>}{!!p.qr_rasm_url&&<Image source={{uri:p.qr_rasm_url.startsWith("http")?p.qr_rasm_url:API_URL+p.qr_rasm_url}} style={styles.qr}/>}</View>)}
   <PickButton title="To‘lov chekini tanlang" file={receipt} onPress={()=>pick(setReceipt)}/>
   <TouchableOpacity style={[styles.primary,busy&&{opacity:.6}]} onPress={submit} disabled={busy}>{busy?<ActivityIndicator color="#fff"/>:<Ionicons name="send" size={18} color="#fff"/>}<Text style={styles.primaryText}>{busy?"Yuborilmoqda...":"Arizani yuborish"}</Text></TouchableOpacity>
 </ScrollView>;
}
function Choice({title,active,onPress}:{title:string;active:boolean;onPress:()=>void}){return <TouchableOpacity onPress={onPress} style={[styles.choice,active&&styles.choiceOn]}><Text style={[styles.choiceText,active&&{color:"#fff"}]}>{title}</Text></TouchableOpacity>}
function Field({value,set,placeholder,keyboard="default"}:any){return <TextInput value={value} onChangeText={set} placeholder={placeholder} keyboardType={keyboard} placeholderTextColor={colors.textFaint} style={styles.input}/>;}
function PickButton({title,file,onPress}:any){return <TouchableOpacity onPress={onPress} style={styles.pick}>{file?<Image source={{uri:file.uri}} style={styles.thumb}/>:<View style={styles.thumbEmpty}><Ionicons name="image-outline" size={20} color={colors.brand}/></View>}<Text style={styles.pickText}>{file?"Rasm tanlandi":title}</Text><Ionicons name="chevron-forward" size={17} color={colors.textFaint}/></TouchableOpacity>}
const styles=StyleSheet.create({page:{flex:1,backgroundColor:colors.bgSoft},center:{flex:1,justifyContent:"center",padding:24,gap:18},title:{fontSize:23,fontWeight:"900",color:colors.text},subtitle:{color:colors.textMuted,lineHeight:20,marginTop:7,marginBottom:16},label:{fontSize:14,fontWeight:"900",color:colors.text,marginTop:18,marginBottom:9},row:{flexDirection:"row",gap:9},choice:{flex:1,padding:13,borderRadius:12,backgroundColor:colors.bg,alignItems:"center",...border.hair},choiceOn:{backgroundColor:colors.brand,borderColor:colors.brand},choiceText:{fontWeight:"800",color:colors.text},tariff:{backgroundColor:colors.bg,borderRadius:14,padding:14,flexDirection:"row",alignItems:"center",gap:10,marginBottom:8,...border.hair},payCard:{backgroundColor:colors.bg,borderRadius:13,padding:13,marginBottom:8,...border.hair},qr:{width:140,height:140,resizeMode:"contain",marginTop:9,alignSelf:"center"},tariffOn:{borderColor:colors.brand,borderWidth:1.5},tariffName:{fontWeight:"900",color:colors.text},muted:{fontSize:11,color:colors.textMuted,marginTop:3},price:{fontSize:13,fontWeight:"900",color:colors.brand},input:{height:49,borderRadius:12,backgroundColor:colors.bg,paddingHorizontal:14,color:colors.text,marginBottom:9,...border.hair},pick:{backgroundColor:colors.bg,borderRadius:13,padding:10,flexDirection:"row",alignItems:"center",gap:11,marginBottom:8,...border.hair},thumb:{width:42,height:42,borderRadius:9},thumbEmpty:{width:42,height:42,borderRadius:9,backgroundColor:colors.brandSoft,alignItems:"center",justifyContent:"center"},pickText:{flex:1,fontSize:12,fontWeight:"700",color:colors.text},primary:{marginTop:22,minHeight:52,borderRadius:14,backgroundColor:colors.brand,flexDirection:"row",gap:9,alignItems:"center",justifyContent:"center"},primaryText:{color:"#fff",fontWeight:"900"}});
