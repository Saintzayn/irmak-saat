/*
 * Firebase settings (public by design: these values identify the project, they are not secrets).
 * Who can WRITE is decided by the Firestore security rules, not by hiding this file.
 * Set projectId to "" to switch the cloud features off and use only the JSON files in data/.
 */
window.IRMAK_FIREBASE = {
  apiKey: "AIzaSyAZRlHfY4Xk_grMVyPOY3NW9kvxV1VkowU",
  projectId: "irmak-saat",
  // The shop owner types a plain username. Firebase needs an e-mail, so we append this domain.
  usernameDomain: "irmak-saat.web.app"
};
