import React,{useCallback,useState} from "react";
import {View,Text,StyleSheet,FlatList,RefreshControl,TouchableOpacity,Alert,Image} from "react-native";
import {useFocusEffect} from "@react-navigation/native";
import {Ionicons} from "@expo/vector-icons";
import {api,API_URL,authHeader} from "../../api";
import {colors,border} from "../../theme";
import {money} from "../../api";
import {Loader,Empty} from "./PanelUI";
type OrderRow={id:number;holat:string;tolov_holati:string;mahsulotlar:any[];jami_narx:number;oldindan_summa:number;qoldiq_summa:number;manzil?:string|null;hudud_nomi?:string|null;chek_rasm_url?:string|null;ai_ochigan_summa?:number|null;ai_xulosasi?:string|null;mijoz_ism?:string|null;mijoz_tel?:string|null};
export default function AdminOrdersScreen({route}:any){
 const {storeId}=route.params;const [rows,setRows]=useState<OrderRow[]>([]);const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);
 const load=useCallback(async()=>{const r=await api<OrderRow[]>(`/api/admin/stores/${storeId}/orders`);setRows(r.ok&&Array.isArray(r.data)?r.data:[]);setLoading(false);},[storeId]);
 useFocusEffect(useCallback(()=>{load();},[load]));
 async function action(id:number,path:string){setBusy(true);const r=await api(`/api/admin/orders/${id}/${path}`,{method:"POST"});setBusy(false);if(!r.ok)Alert.alert("Amal bajarilmadi",(r.data as any)?.detail||"Server bilan bog‘lanib bo‘lmadi.");else{Alert.alert("Bajarildi","Buyurtma holati yangilandi.");load();}}
 if(loading)return <Loader/>;
 return <FlatList style={{backgroundColor:colors.bgSoft}} contentContainerStyle={{padding:15,paddingBottom:35}} data={rows} keyExtractor={o=>String(o.id)} refreshControl={<RefreshControl refreshing={false} onRefresh={load}/>} ListEmptyComponent={<Empty text="Buyurtmalar yo‘q."/>}
 renderItem={({item:o})=><View style={styles.card}><View style={styles.top}><Text style={styles.code}>#{o.id}</Text><Text style={styles.status}>{o.holat}</Text></View><Text style={styles.customer}>{o.mijoz_ism||"Mijoz"}{o.mijoz_tel?` · ${o.mijoz_tel}`:""}</Text>{(o.mahsulotlar||[]).map((m,i)=><Text key={i} style={styles.item}>{m.nomi} × {m.soni}</Text>)}{!!o.manzil&&<Text style={styles.meta}>📍 {o.manzil}</Text>}{!!o.hudud_nomi&&<Text style={styles.meta}>{o.hudud_nomi}</Text>}
 <View style={styles.money}><Text style={styles.meta}>Jami {money(o.jami_narx)} so‘m</Text><Text style={styles.amount}>Oldindan {money(o.oldindan_summa)} so‘m</Text></View>
 {!!o.chek_rasm_url&&<View style={styles.chek}><Image source={{uri:o.chek_rasm_url.startsWith("http")?o.chek_rasm_url:API_URL+o.chek_rasm_url,headers:authHeader()}} style={styles.chekImage}/><Text style={styles.chekText}>To‘lov cheki</Text></View>}
 {!!o.ai_xulosasi&&<Text style={styles.meta}>AI tekshiruvi: {o.ai_xulosasi}{o.ai_ochigan_summa!=null?` · ${money(o.ai_ochigan_summa)} so‘m`:""}</Text>}
 <View style={styles.actions}>
 {o.holat==="tolov_kutilmoqda"&&<><TouchableOpacity disabled={busy||!o.chek_rasm_url} style={styles.approve} onPress={()=>action(o.id,"payment/accept")}><Text style={styles.actionText}>Chekni tasdiqlash</Text></TouchableOpacity><TouchableOpacity disabled={busy} style={styles.reject} onPress={()=>Alert.alert("Chekni rad etish","Chekni rad etasizmi?",[{text:"Yo‘q",style:"cancel"},{text:"Rad etish",style:"destructive",onPress:()=>action(o.id,"payment/reject")}])}><Text style={styles.actionText}>Chekni rad etish</Text></TouchableOpacity></>}
 {o.holat==="yangi"&&o.tolov_holati==="tasdiqlandi"&&<TouchableOpacity disabled={busy} style={styles.approve} onPress={()=>action(o.id,"accept")}><Text style={styles.actionText}>Buyurtmani qabul qilish</Text></TouchableOpacity>}
 {(o.holat==="tayyorlanmoqda"||o.holat==="yolda")&&o.yetkazish_rejimi!=="platforma"&&<TouchableOpacity disabled={busy} style={styles.approve} onPress={()=>action(o.id,"delivered")}><Text style={styles.actionText}>Topshirildi</Text></TouchableOpacity>}
 </View></View>}
 />;
}
const styles=StyleSheet.create({card:{backgroundColor:colors.bg,borderRadius:16,padding:15,marginBottom:12,...border.hair},top:{flexDirection:"row",justifyContent:"space-between"},code:{fontSize:17,fontWeight:"900",color:colors.brand},status:{fontSize:11,fontWeight:"800",color:colors.store},customer:{fontSize:13,fontWeight:"800",color:colors.text,marginTop:10},item:{fontSize:12,color:colors.text,marginTop:5},meta:{fontSize:11,color:colors.textMuted,marginTop:6},money:{borderTopWidth:1,borderTopColor:colors.lineSoft,marginTop:10,paddingTop:10,gap:4},amount:{fontSize:14,fontWeight:"900",color:colors.brand},chek:{flexDirection:"row",alignItems:"center",gap:7,paddingVertical:10},chekText:{fontSize:12,color:colors.info,fontWeight:"800"},chekImage:{width:70,height:70,borderRadius:9,backgroundColor:colors.secondaryBg},actions:{flexDirection:"row",gap:8,marginTop:10},approve:{flex:1,backgroundColor:colors.store,borderRadius:10,padding:11,alignItems:"center"},reject:{flex:1,backgroundColor:colors.sale,borderRadius:10,padding:11,alignItems:"center"},actionText:{fontSize:11,fontWeight:"900",color:"#fff"}});
