import { StyleSheet } from 'react-native';

import { VictoriaColors } from '@/constants/victoria-theme';

export const styles = StyleSheet.create({
  loadingWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  loader: {
    marginVertical: 20,
  },
  error: {
    color: '#ff8a8a',
    marginBottom: 12,
  },
  empty: {
    color: 'rgba(255, 255, 255, 0.55)',
  },
  cardsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginBottom: 32,
  },
  card: {
    minWidth: 200,
    flexBasis: '30%',
  },
  adminBlock: {
    marginBottom: 32,
  },
  adminRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 12,
  },
  crearBoton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: VictoriaColors.darkerGreen,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  crearBotonTexto: {
    color: VictoriaColors.white,
    fontWeight: '600',
    fontSize: 13,
  },
  cupo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  cupoTexto: {
    color: VictoriaColors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  sectionLabel: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.6)',
    marginBottom: 12,
  },
  list: {
    gap: 12,
  },
});


export default styles;
