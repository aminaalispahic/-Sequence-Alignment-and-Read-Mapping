export interface StageDef {
  id: string;
  label: string;      // Bosnian for presentation mode default
  labelEn: string;
  descBs: string;     // short explanation shown during the stage
  descEn: string;
}

// The six cinematic stages, in order. Timeline and step controls are generated from this.
export const STAGES: StageDef[] = [
  {
    id: 'ref',
    label: 'Referentni genom',
    labelEn: 'The reference genome',
    descBs: 'Referentni genom je dugačak niz nukleotida (A, T, C, G). Protiv njega se mapiraju kratki readovi.',
    descEn: 'The reference genome is a long nucleotide sequence. Short reads are mapped against it.',
  },
  {
    id: 'read',
    label: 'Read se pojavljuje',
    labelEn: 'The read appears',
    descBs: 'Kratki DNK read (obično ~100–200 baza) ulazi u scenu i traži svoje mjesto u genomu.',
    descEn: 'A short DNA read enters the scene, looking for its place in the genome.',
  },
  {
    id: 'seeding',
    label: 'k-mer indeks i seeding',
    labelEn: 'k-mer index and seeding',
    descBs: 'Referenca je podijeljena u k-mere. Kandidati se biraju dijagonalnim glasanjem: d = p − offset.',
    descEn: 'The reference is divided into k-mers. Candidates are found by diagonal voting: d = p − offset.',
  },
  {
    id: 'approach',
    label: 'Read prilazi genomu',
    labelEn: 'The read approaches the genome',
    descBs: 'Read se približava kandidatskoj regiji. Poklapanja svijetle zeleno, zamjene crveno, praznine imaju svoje oznake.',
    descEn: 'The read approaches the candidate region. Matches glow green, mismatches red, gaps get distinct markers.',
  },
  {
    id: 'sw',
    label: 'Smith-Waterman poravnanje',
    labelEn: 'Smith-Waterman alignment',
    descBs: 'Dinamičko programiranje računa optimalno lokalno poravnanje. Traka (band) smanjuje broj izračunatih ćelija.',
    descEn: 'Dynamic programming computes the optimal local alignment. The band reduces the number of computed cells.',
  },
  {
    id: 'result',
    label: 'Konačno mapiranje',
    labelEn: 'Final read mapping',
    descBs: 'Read se veže na svoju poziciju u genomu. Rezultat uključuje skor, CIGAR string i lanac.',
    descEn: 'The read attaches to its position in the genome. The result includes score, CIGAR string and strand.',
  },
];
