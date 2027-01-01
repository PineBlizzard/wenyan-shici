/**
 * 五档形态 × 基础/开心 贴图（下标与 shared `PET_FORMS` 同序）。
 *
 * R8 第 3 步抽出：桌宠本体（PetCompanion）与养成面板的五形态图鉴（PetSheet）共用这一份，
 * 素材路径只写一处；两张开心帧（baby / final）是 2026-12-30 重出的透明底版本（R8-01）。
 */
import eggBase from '@/assets/pet/egg-base.webp';
import eggHappy from '@/assets/pet/egg-happy.webp';
import babyBase from '@/assets/pet/baby-base.webp';
import babyHappy from '@/assets/pet/baby-happy.webp';
import teenBase from '@/assets/pet/teen-base.webp';
import teenHappy from '@/assets/pet/teen-happy.webp';
import adultBase from '@/assets/pet/adult-base.webp';
import adultHappy from '@/assets/pet/adult-happy.webp';
import finalBase from '@/assets/pet/final-base.webp';
import finalHappy from '@/assets/pet/final-happy.webp';

export interface PetArt {
  base: string;
  happy: string;
}

export const PET_ART: readonly PetArt[] = [
  { base: eggBase, happy: eggHappy },
  { base: babyBase, happy: babyHappy },
  { base: teenBase, happy: teenHappy },
  { base: adultBase, happy: adultHappy },
  { base: finalBase, happy: finalHappy },
];
