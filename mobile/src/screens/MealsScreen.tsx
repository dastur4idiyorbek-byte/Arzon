import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, Image, StyleSheet, ActivityIndicator, RefreshControl } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api, money, API_URL } from "../api";
import { colors, radius, spacing, font, border } from "../theme";
import { Product, effPrice, rasmUrl } from "../types";
import { useCart } from "../cart/CartContext";

type Store = { id:number; nomi:string; turi:string; tarif_turi:string; logo?:string|null; ochiq?:boolean; manzil?:string|null; sotish_toxtatilgan?:boolean };
const CATS = ["Barchasi","Milliy taomlar","Pitsa","Fast-food","Ichimliklar","Shirinliklar"];

export default function MealsScreen({navigation}:any) {
  const {add}=useCart();
  const [stores,setStores]=useState<Store[]>([]);
  const [products,setProducts]=useState<Product[]>([]);
  const [selected,setSelected]=useState<number|null>(null);
  const [selectedDetail,setSelectedDetail]=useState<any>(null);
  const [category,setCategory]=useState("Barchasi");
  const [loading,setLoading]=useState(true);
  const load=useCallback(async()=>{
    const [s,p]=await Promise.all([api<Store[]>("/api/stores"),api<Product[]>("/api/products")]);
    const cafes=(s.ok&&Array.isArray(s.data)?s.data:[]).filter(x=>x.tarif_turi==="kafe"||x.turi==="kafe");
    setStores(cafes);
    setProducts(p.ok&&Array.isArray(p.data)?p.data:[]);
    setLoading(false);
  },[]);
  useEffect(()=>{load();},[load]);
  useEffect(()=>{if(selected){api<any>(`/api/stores/${selected}`).then(r=>setSelectedDetail(r.ok?r.data:null));}else setSelectedDetail(null);},[selected]);
  const cafeIds=useMemo(()=>new Set(stores.map(s=>s.id)),[stores]);
  const meals=products.filter(p=>cafeIds.has(p.store_id)&&(!selected||p.store_id===selected));
  const categoryKey=category.toLowerCase().split(" ")[0].replace(/lar$/,"");
  const visible=meals.filter(p=>category==="Barchasi"||p.kategoriya?.toLowerCase().includes(categoryKey));
  const storeFor=(id:number)=>stores.find(s=>s.id===id);
  const chosen=stores.find(s=>s.id===selected);

  return <ScrollView style={styles.page} contentContainerStyle={{paddingBottom:30}} refreshControl={<RefreshControl refreshing={false} onRefresh={load}/>}>
    <View style={styles.header}><View><Text style={styles.eyebrow}>ARZON FOOD</Text><Text style={styles.heading}>Taomlar</Text><Text style={styles.sub}>Yaqin kafelardan sevimli taomingiz</Text></View><View style={styles.foodIcon}><Ionicons name="restaurant" size={23} color={colors.brand}/></View></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      <TouchableOpacity onPress={()=>setSelected(null)} style={[styles.chip,!selected&&styles.chipOn]}><Text style={[styles.chipText,!selected&&styles.chipTextOn]}>Barcha kafelar</Text></TouchableOpacity>
      {stores.map(s=><TouchableOpacity key={s.id} onPress={()=>setSelected(s.id)} style={[styles.chip,selected===s.id&&styles.chipOn]}><Text style={[styles.chipText,selected===s.id&&styles.chipTextOn]}>{s.nomi}</Text></TouchableOpacity>)}
    </ScrollView>
    {!selected&&<><Text style={styles.section}>Kafelar</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storeList}>
      {stores.map(s=><TouchableOpacity key={s.id} style={styles.storeCard} onPress={()=>setSelected(s.id)}>
        {s.logo?<Image source={{uri:s.logo.startsWith("http")?s.logo:API_URL+s.logo}} style={styles.storeImg}/>:<View style={styles.storePlaceholder}><Ionicons name="restaurant" size={25} color={colors.brand}/></View>}
        <Text style={styles.storeName} numberOfLines={1}>{s.nomi}</Text><Text style={[styles.open,s.ochiq?styles.openYes:styles.openNo]}>{s.ochiq?"Ochiq":"Yopiq"}</Text>
      </TouchableOpacity>)}
    </ScrollView></>}
    {selected&&<View style={styles.selectedCard}><TouchableOpacity onPress={()=>setSelected(null)} style={styles.back}><Ionicons name="arrow-back" size={17} color={colors.brand}/><Text style={styles.backText}>Kafelarga qaytish</Text></TouchableOpacity><Text style={styles.selectedName}>{chosen?.nomi}</Text><Text style={styles.sub}>{selectedDetail?.manzil||chosen?.manzil||"Manzil ko‘rsatilmagan"}</Text><Text style={[styles.open,chosen?.ochiq?styles.openYes:styles.openNo]}>{chosen?.ochiq?"Hozir ochiq":"Hozir yopiq"}</Text>{!!selectedDetail?.tayyorlanish_vaqti&&<Text style={styles.sub}>O‘rtacha tayyorlanish: {selectedDetail.tayyorlanish_vaqti} daqiqa</Text>}{!!selectedDetail?.ish_vaqti&&<Text style={styles.sub}>Ish vaqti: {selectedDetail.ish_vaqti}</Text>}</View>}
    <Text style={styles.section}>Menyu</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {CATS.map(c=><TouchableOpacity key={c} onPress={()=>setCategory(c)} style={[styles.chip,category===c&&styles.chipOn]}><Text style={[styles.chipText,category===c&&styles.chipTextOn]}>{c}</Text></TouchableOpacity>)}
    </ScrollView>
    {loading?<ActivityIndicator color={colors.brand} style={{marginTop:35}}/>:visible.length===0?<View style={styles.empty}><Ionicons name="fast-food-outline" size={36} color={colors.textFaint}/><Text style={styles.emptyTitle}>Hozircha taomlar yo‘q</Text><Text style={styles.sub}>Kafelar menyusiga yangi taomlar qo‘shilganda shu yerda ko‘rinadi.</Text></View>:
      <View style={styles.grid}>{visible.map(p=><TouchableOpacity key={p.id} style={styles.mealCard} onPress={()=>navigation.navigate("Product",{product:p})}>
        {rasmUrl(p)?<Image source={{uri:rasmUrl(p)!}} style={styles.mealImg}/>:<View style={styles.mealPlaceholder}><Ionicons name="restaurant-outline" size={28} color={colors.textFaint}/></View>}
        <View style={styles.mealInfo}><Text style={styles.mealStore}>{p.store_nomi}</Text><Text style={styles.mealName} numberOfLines={2}>{p.nomi}</Text>{!!p.porsiya&&<Text style={styles.sub}>{p.porsiya}</Text>}{!!p.tayyorlanish_daq&&<Text style={styles.sub}>{p.tayyorlanish_daq} daqiqa</Text>}<Text style={styles.price}>{money(effPrice(p))} so‘m</Text>
          <TouchableOpacity disabled={!!p.stop_list||!!p.tugadi||!!p.sotish_toxtatilgan||storeFor(p.store_id)?.ochiq===false} onPress={()=>add(p,null,null)} style={[styles.add, (p.stop_list||p.tugadi||p.sotish_toxtatilgan||storeFor(p.store_id)?.ochiq===false)&&{backgroundColor:colors.textFaint}]}><Text style={styles.addText}>{p.stop_list||p.tugadi?"Tugadi":p.sotish_toxtatilgan?"Sotish to‘xtatilgan":storeFor(p.store_id)?.ochiq===false?"Kafe yopiq":"Savatga qo‘shish"}</Text></TouchableOpacity>
        </View>
      </TouchableOpacity>)}</View>}
  </ScrollView>;
}
const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:colors.bgSoft},header:{padding:20,paddingTop:18,flexDirection:"row",justifyContent:"space-between",alignItems:"center",backgroundColor:colors.bg},eyebrow:{fontSize:10,fontWeight:"900",letterSpacing:1.5,color:colors.brand},heading:{fontSize:27,fontWeight:"900",color:colors.text,marginTop:3},sub:{fontSize:12,color:colors.textMuted,marginTop:3},foodIcon:{width:48,height:48,borderRadius:17,backgroundColor:colors.brandSoft,alignItems:"center",justifyContent:"center"},
 chips:{paddingHorizontal:16,paddingVertical:13,gap:8},chip:{paddingHorizontal:14,paddingVertical:9,borderRadius:99,backgroundColor:colors.bg,...border.hair},chipOn:{backgroundColor:colors.text,borderColor:colors.text},chipText:{fontSize:12,fontWeight:"700",color:colors.textMuted},chipTextOn:{color:"#fff"},
 section:{fontSize:17,fontWeight:"900",color:colors.text,marginHorizontal:18,marginTop:12,marginBottom:3},storeList:{paddingHorizontal:16,gap:12,paddingVertical:12},storeCard:{width:124,backgroundColor:colors.bg,borderRadius:17,padding:10,...border.hair},storeImg:{width:"100%",height:82,borderRadius:12,backgroundColor:colors.secondaryBg},storePlaceholder:{height:82,borderRadius:12,backgroundColor:colors.brandSoft,alignItems:"center",justifyContent:"center"},storeName:{fontSize:12,fontWeight:"800",color:colors.text,marginTop:8},open:{fontSize:11,fontWeight:"800",marginTop:4},openYes:{color:colors.store},openNo:{color:colors.sale},
 selectedCard:{marginHorizontal:16,marginTop:12,padding:16,backgroundColor:colors.bg,borderRadius:18,...border.hair},back:{flexDirection:"row",gap:7,alignItems:"center"},backText:{color:colors.brand,fontWeight:"800",fontSize:12},selectedName:{fontSize:19,fontWeight:"900",color:colors.text,marginTop:10},
 grid:{paddingHorizontal:14,gap:12},mealCard:{backgroundColor:colors.bg,borderRadius:18,overflow:"hidden",flexDirection:"row",...border.hair},mealImg:{width:116,height:142,backgroundColor:colors.secondaryBg},mealPlaceholder:{width:116,height:142,backgroundColor:colors.secondaryBg,alignItems:"center",justifyContent:"center"},mealInfo:{flex:1,padding:12,justifyContent:"center"},mealStore:{fontSize:10,color:colors.store,fontWeight:"800"},mealName:{fontSize:14,color:colors.text,fontWeight:"900",marginTop:4},price:{fontSize:16,color:colors.brand,fontWeight:"900",marginTop:7},add:{marginTop:8,backgroundColor:colors.brand,borderRadius:10,paddingVertical:8,alignItems:"center"},addText:{color:"#fff",fontSize:11,fontWeight:"900"},
 empty:{alignItems:"center",padding:38,gap:9},emptyTitle:{fontSize:16,fontWeight:"800",color:colors.text}
});
