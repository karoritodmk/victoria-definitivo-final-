import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

import { styles } from './credenciales-aviso.styles';

/**
 * Cómo le llegaron sus credenciales a una cuenta recién creada (o a la que se le
 * reenvió la contraseña):
 *  - `enviado`: el servidor mandó el usuario (su documento) y una contraseña
 *    temporal al correo personal; quien creó la cuenta NO ve la contraseña.
 *  - `contrasena`: RESPALDO. Solo viene cuando el servidor no tiene el correo
 *    configurado (o se activó MOSTRAR_CONTRASENA_TEMPORAL): se muestra aquí
 *    para entregarla en mano.
 */
export function CredencialesAviso({
  correo,
  documento,
  enviado,
  contrasena,
}: {
  correo?: string | null;
  documento?: string | null;
  enviado: boolean;
  contrasena?: string | null;
}) {
  return (
    <View style={styles.caja}>
      {enviado ? (
        <>
          <Text style={styles.titulo}>
            <Ionicons name="mail-outline" size={15} color="#143520" /> Credenciales enviadas
          </Text>
          <Text style={styles.linea}>
            Enviamos el usuario (su número de documento) y una contraseña temporal a {correo || 'su correo personal'}.
            Deberá cambiarla en su primer ingreso.
          </Text>
        </>
      ) : null}

      {contrasena ? (
        <>
          <Text style={styles.titulo}>Contraseña temporal</Text>
          {documento ? <Text style={styles.linea}>Usuario: {documento}</Text> : null}
          <Text style={styles.claveEtiqueta}>Contraseña:</Text>
          <Text style={styles.clave}>{contrasena}</Text>
          <Text style={styles.aviso}>
            {enviado
              ? 'Se muestra también aquí porque está activada la opción de mostrar contraseñas.'
              : 'El servidor no tiene el correo configurado, por eso la contraseña se muestra aquí una sola vez. Entrégasela a la persona: deberá cambiarla en su primer ingreso.'}
          </Text>
        </>
      ) : null}

      {!enviado && !contrasena ? (
        <Text style={styles.linea}>La cuenta se creó, pero no se pudo preparar el envío de credenciales.</Text>
      ) : null}
    </View>
  );
}
