import React from "react";
import {ScrollView,View,Text,StyleSheet} from "react-native";
import {colors,spacing} from "../theme";
const items=[
 ["1. Umumiy qoidalar","ARZON foydalanuvchilari ilovadan qonuniy maqsadlarda va halol savdo tamoyillariga rioya qilgan holda foydalanadi."],
 ["2. Mahsulot ma’lumotlari","Sotuvchi mahsulot nomi, narxi, holati, tavsifi va rasmlarining haqqoniy bo‘lishi uchun javobgar."],
 ["3. Buyurtma va to‘lov","Buyurtma rasmiylashtirishdan oldin yakuniy summa, yetkazish usuli va to‘lov shartlarini tekshiring. To‘lov faqat ilovada ko‘rsatilgan usullar orqali amalga oshiriladi."],
 ["4. Yetkazib berish","Yetkazish muddati hudud va tanlangan vaqt oralig‘iga bog‘liq. Qabul qilish vaqtida buyurtmani tekshiring."],
 ["5. Shikoyatlar","Muammo yuzaga kelsa, buyurtma sahifasidan shikoyat yuboring. Murojaat ko‘rib chiqilib, javob ilovada ko‘rsatiladi."],
 ["6. Maxfiylik","Pasport va shaxsni tasdiqlovchi ma’lumotlar faqat sotuvchi arizasini ko‘rib chiqish maqsadida ishlatiladi."],
];
export default function RulesScreen(){return <ScrollView style={styles.page} contentContainerStyle={{padding:spacing.lg,paddingBottom:40}}><Text style={styles.title}>ARZON’dan foydalanish qoidalari</Text><Text style={styles.intro}>Buyurtma berish va savdo qilishdan oldin quyidagi qoidalar bilan tanishing.</Text>{items.map(([h,b])=><View key={h} style={styles.card}><Text style={styles.heading}>{h}</Text><Text style={styles.body}>{b}</Text></View>)}</ScrollView>}
const styles=StyleSheet.create({page:{flex:1,backgroundColor:colors.bgSoft},title:{fontSize:23,fontWeight:"900",color:colors.text},intro:{fontSize:13,color:colors.textMuted,lineHeight:20,marginTop:8,marginBottom:18},card:{backgroundColor:colors.bg,borderRadius:15,padding:16,marginBottom:10},heading:{fontSize:14,fontWeight:"900",color:colors.text},body:{fontSize:13,color:colors.textMuted,lineHeight:21,marginTop:7}});
