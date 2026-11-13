# EKS 스토리지 — EBS, EFS, PVC

> 최종 업데이트: 2026-10-26 | Kubernetes 1.30+, Amazon EKS, AWS EBS/EFS CSI Driver 기준

## 개념
EKS에서 Pod가 데이터를 남기려면 **AWS의 실제 스토리지(EBS, EFS 등)** 와 **쿠버네티스의 스토리지 추상화(PVC, PV, StorageClass)** 두 층이 맞물려야 한다. EBS·EFS는 "물건"이고 PVC는 "그 물건을 달라는 주문서"라서, 셋은 같은 층위에서 비교할 대상이 아니다.

식당에 비유하면 이렇다. 손님(Pod)은 "2인분 주세요"라고 주문서(PVC)만 낸다. 주방(StorageClass + CSI 드라이버)이 어떤 재료(EBS냐 EFS냐)로 만들지 정하고, 완성된 요리(PV)가 손님 테이블에 놓인다. 손님은 재료 산지를 몰라도 된다.

| 구분 | 무엇인가 | 층위 |
|------|----------|------|
| EBS | EC2 한 대에 붙이는 블록 스토리지 (가상 디스크) | AWS 스토리지 |
| EFS | 여러 대가 동시에 붙는 관리형 NFS 파일시스템 | AWS 스토리지 |
| PV | 클러스터에 등록된 실제 볼륨 하나 | 쿠버네티스 리소스 |
| PVC | Pod가 "이런 스토리지를 달라"고 내는 요청 | 쿠버네티스 리소스 |
| StorageClass | PVC가 들어오면 어떤 스토리지를 어떤 옵션으로 만들지 정한 템플릿 | 쿠버네티스 리소스 |

## 배경/역사
- **2008년** AWS가 EC2용 블록 스토리지로 EBS를 출시했다. 그전까지 EC2 디스크는 인스턴스가 꺼지면 사라지는 인스턴스 스토어뿐이었다.
- **2016년** 여러 인스턴스가 함께 마운트하는 관리형 NFS인 EFS가 정식 출시됐다.
- 쿠버네티스는 초기부터 PV/PVC로 "스토리지 요청"과 "실제 스토리지"를 분리했고, 1.6에서 StorageClass 기반 **동적 프로비저닝**이 GA가 되면서 PVC만 만들면 볼륨이 자동 생성되는 구조가 자리 잡았다.
- 처음엔 EBS 연동 코드가 쿠버네티스 본체에 들어 있었다(in-tree 플러그인). 클라우드마다 본체에 코드를 넣는 방식이 한계에 부딪히면서 **CSI(Container Storage Interface)** 표준이 1.13에서 GA가 됐고, AWS 스토리지 연동은 별도 CSI 드라이버로 옮겨갔다. in-tree EBS 플러그인은 1.27에서 제거됐다.
- 그래서 지금 EKS에서 EBS·EFS를 쓰려면 **EBS CSI Driver / EFS CSI Driver를 애드온으로 따로 설치**해야 한다. 최신 EKS 클러스터는 예전 `gp2` StorageClass를 기본값으로 지정하지 않으므로, 기본 StorageClass도 직접 정하는 게 일반적이다.

## 쿠버네티스 스토리지 추상화

### PVC (PersistentVolumeClaim)
Pod가 필요한 스토리지의 **용량과 접근 방식**을 적은 요청서다. 앱 개발자는 PVC만 작성하고, 뒤에 무엇이 붙는지는 신경 쓰지 않는다.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: data
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: gp3
  resources:
    requests:
      storage: 20Gi
```

Pod에서는 PVC 이름으로 마운트한다.

```yaml
spec:
  containers:
    - name: app
      volumeMounts:
        - name: data
          mountPath: /var/lib/data
  volumes:
    - name: data
      persistentVolumeClaim:
        claimName: data
```

### PV (PersistentVolume)
실제 볼륨(EBS 볼륨 하나, EFS 디렉터리 하나)을 클러스터에 등록한 리소스다. 주문서(PVC)에 맞춰 받은 **실물**이고, PVC와 1:1로 묶인다(Bound). 동적 프로비저닝을 쓰면 사람이 PV를 직접 만들 일은 거의 없다.

### StorageClass
PVC가 들어왔을 때 **어떤 드라이버로, 어떤 옵션의 스토리지를 만들지** 정한 템플릿이다. 식당 메뉴판처럼 "gp3 디스크", "EFS 공유 폴더" 같은 선택지를 미리 정의해두고, PVC는 `storageClassName`으로 그중 하나를 고른다.

### 동적 프로비저닝 흐름
PVC를 만들면 CSI 드라이버가 AWS API를 호출해 실제 볼륨을 만들고, PV로 등록한 뒤 PVC와 묶는다.

```mermaid
sequenceDiagram
    participant U as 사용자
    participant K as Kubernetes API
    participant C as CSI Controller
    participant A as AWS API
    participant N as CSI Node (해당 노드)
    U->>K: PVC 생성 (storageClassName: gp3)
    K->>C: 프로비저닝 요청
    C->>A: CreateVolume (EBS) / CreateAccessPoint (EFS)
    A-->>C: 볼륨 ID
    C->>K: PV 생성, PVC와 Bound
    K->>N: Pod 스케줄 후 마운트 지시
    N->>N: 노드에 attach / mount
```

### 접근 모드 (accessModes)
볼륨을 **몇 개 노드에서, 읽기만 하느냐 쓰기까지 하느냐**를 정한다. 스토리지 종류마다 지원하는 모드가 다르고, 지원하지 않는 모드로 PVC를 내면 `Pending`에서 멈춘다.

| 모드 | 의미 | EBS | EFS |
|------|------|-----|-----|
| ReadWriteOnce (RWO) | 노드 1대에서 읽기/쓰기 | O | O |
| ReadOnlyMany (ROX) | 여러 노드에서 읽기 전용 | X | O |
| ReadWriteMany (RWX) | 여러 노드에서 읽기/쓰기 | X | O |
| ReadWriteOncePod (RWOP) | Pod 1개만 읽기/쓰기 | O | O |

RWO는 "Pod 1개"가 아니라 **"노드 1대"** 기준이다. 같은 노드에 뜬 Pod 여러 개는 RWO 볼륨을 함께 마운트할 수 있다. 정말 Pod 하나만 쓰게 하려면 RWOP를 쓴다.

### reclaimPolicy
PVC를 지웠을 때 **뒤에 있는 실제 볼륨을 어떻게 할지** 정한다.

| 값 | 동작 | 쓰는 경우 |
|----|------|-----------|
| Delete | PV와 실제 EBS 볼륨(또는 EFS 액세스 포인트)까지 삭제 | 동적 프로비저닝 기본값, 개발 환경 |
| Retain | PV와 실제 볼륨을 남김 | 운영 DB처럼 실수로 지우면 안 되는 데이터 |

`helm uninstall`이나 네임스페이스 삭제로 PVC가 같이 지워지면 `Delete` 정책에서는 데이터도 함께 사라진다. 운영 데이터용 StorageClass는 `Retain`으로 따로 두는 편이 안전하다.

## CSI 드라이버
CSI는 쿠버네티스와 스토리지 제품 사이의 **표준 어댑터 규격**이다. 해외여행용 멀티 어댑터처럼, 쿠버네티스는 CSI 규격만 알고 각 스토리지 벤더가 자기 드라이버를 그 규격에 맞춰 만든다.

| 구성요소 | 배포 형태 | 역할 |
|----------|-----------|------|
| Controller | Deployment | 볼륨 생성·삭제·스냅샷 등 AWS API 호출 |
| Node Plugin | DaemonSet (노드마다 1개) | 해당 노드에서 실제 attach·mount |

AWS API를 호출하므로 드라이버에 **IAM 권한**이 필요하다. EKS Pod Identity 또는 IRSA로 서비스 계정에 역할을 붙인다.

```bash
aws eks create-addon --cluster-name my-cluster --addon-name aws-ebs-csi-driver
aws eks create-addon --cluster-name my-cluster --addon-name aws-efs-csi-driver
```

EFS 드라이버 구성요소의 상세는 [efs-csi-driver](./efs-csi-driver.md) 참고.

## Amazon EBS (Elastic Block Store)
EC2 한 대에 꽂는 **네트워크 연결 디스크**다. 노트북에 꽂는 외장 SSD처럼 한 번에 한 대에만 붙고, 떼서 같은 지역(AZ)의 다른 인스턴스에 다시 꽂을 수 있다. 인스턴스를 꺼도 데이터는 남는다.

### 특징
- **단일 AZ에 존재**한다. ap-northeast-2a에서 만든 볼륨은 2a의 인스턴스에만 붙는다.
- 블록 디바이스라서 OS가 파일시스템(ext4, xfs)을 올려 쓴다. 지연이 낮아 **DB에 적합**하다.
- **프로비저닝한 용량만큼** 과금된다. 실제 사용량과 무관하다.
- 스냅샷을 찍으면 S3에 증분 백업되고, 스냅샷으로 다른 AZ에 볼륨을 새로 만들 수 있다.

### 볼륨 타입

| 타입 | 종류 | 특징 | 용도 |
|------|------|------|------|
| gp3 | 범용 SSD | 기본 3,000 IOPS / 125 MiB/s, 용량과 별개로 성능 조정 가능 | 대부분의 워크로드 (기본 선택) |
| gp2 | 범용 SSD (이전 세대) | 용량에 비례해 IOPS 증가 | 기존 클러스터 호환 |
| io2 | 프로비저닝 IOPS SSD | 높은 IOPS 보장, 높은 내구성 | 고성능 DB |
| st1 | 처리량 최적화 HDD | 순차 읽기/쓰기에 강함 | 로그, 빅데이터 |
| sc1 | 콜드 HDD | 가장 저렴 | 거의 안 읽는 데이터 |

gp2보다 gp3가 같은 성능에서 더 저렴하므로 새로 만드는 StorageClass는 gp3로 둔다.

### EKS에서 사용

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: gp3
  annotations:
    storageclass.kubernetes.io/is-default-class: "true"
provisioner: ebs.csi.aws.com
parameters:
  type: gp3
  encrypted: "true"
volumeBindingMode: WaitForFirstConsumer
allowVolumeExpansion: true
reclaimPolicy: Delete
```

StatefulSet은 `volumeClaimTemplates`로 **레플리카마다 EBS 볼륨을 하나씩** 받는다. DB, Kafka, Redis 영속화처럼 인스턴스마다 자기 데이터를 갖는 구조에 맞다.

```yaml
volumeClaimTemplates:
  - metadata:
      name: data
    spec:
      accessModes: ["ReadWriteOnce"]
      storageClassName: gp3
      resources:
        requests:
          storage: 50Gi
```

### AZ에 묶이는 문제와 WaitForFirstConsumer
EBS가 단일 AZ에 있기 때문에 생기는 대표적인 장애가 있다.

1. `volumeBindingMode: Immediate`면 PVC를 만드는 즉시 아무 AZ에나 볼륨이 생긴다. 그런데 Pod는 다른 AZ 노드에 스케줄되면 볼륨을 못 붙여 `Pending`에 걸린다.
2. 볼륨이 이미 2a에 있는데 2a 노드가 모두 사라지거나 꽉 차면, Pod는 다른 AZ로 옮겨갈 수 없다.

`WaitForFirstConsumer`는 **Pod가 스케줄될 노드가 정해진 뒤에 그 AZ에 볼륨을 만든다.** 1번 문제는 이걸로 해결된다. 2번은 AZ마다 노드가 남도록 노드 그룹(또는 Karpenter NodePool)을 AZ별로 구성해서 대비한다.

### 볼륨 확장과 다중 연결
- StorageClass에 `allowVolumeExpansion: true`가 있으면 PVC의 `storage` 값만 올려도 EBS 볼륨과 파일시스템이 함께 커진다. **줄이는 건 불가능**하다.
- io1/io2에는 여러 인스턴스에 동시에 붙는 Multi-Attach가 있지만, 일반 파일시스템(ext4, xfs)으로는 데이터가 깨진다. 클러스터 인지형 파일시스템이 필요한 특수 기능이라, 공유 스토리지가 필요하면 EFS를 쓰는 게 맞다.

## Amazon EFS (Elastic File System)
여러 서버가 동시에 마운트하는 **관리형 NFS 공유 폴더**다. 사무실 NAS처럼 모든 PC가 같은 폴더를 함께 보고, 한 사람이 저장하면 다른 사람에게도 바로 보인다.

### 특징
- **리전 단위**로 존재하고, AZ마다 마운트 타깃을 두면 모든 AZ의 노드가 같은 파일시스템을 마운트한다.
- **ReadWriteMany**를 지원하므로 Deployment의 레플리카 여러 개가 같은 볼륨을 함께 쓴다.
- 용량을 미리 정하지 않고, **저장한 만큼** 과금된다. 자동으로 늘고 줄어든다.
- 네트워크 파일시스템이라 EBS보다 **지연이 크고 GB당 단가가 비싸다.** 자주 안 쓰는 파일은 수명 주기 정책으로 저렴한 스토리지 클래스(IA, Archive)로 자동 이동시킬 수 있다.
- 처리량 모드는 사용량에 따라 자동 조절되는 **Elastic**이 기본 권장값이다.

### EKS에서 사용
EFS CSI 드라이버는 PVC마다 **EFS 액세스 포인트**(파일시스템 안의 전용 디렉터리)를 하나씩 만들어주는 방식으로 동적 프로비저닝을 한다. EFS 파일시스템 자체는 Terraform이나 콘솔로 미리 만들어둔다.

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: efs
provisioner: efs.csi.aws.com
parameters:
  provisioningMode: efs-ap
  fileSystemId: fs-0123456789abcdef0
  directoryPerms: "700"
reclaimPolicy: Delete
```

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: shared-uploads
spec:
  accessModes: ["ReadWriteMany"]
  storageClassName: efs
  resources:
    requests:
      storage: 5Gi
```

EFS는 용량 제한이 없어서 PVC의 `storage` 값은 **문법상 필수일 뿐 실제로는 무시된다.**

마운트가 안 될 때 가장 흔한 원인은 네트워크 설정이다. 노드가 있는 **모든 AZ에 마운트 타깃**이 있어야 하고, 마운트 타깃의 보안 그룹이 노드에서 오는 **NFS(TCP 2049)** 를 허용해야 한다.

### 적합하지 않은 경우
EFS 위에 MySQL·PostgreSQL 같은 DB를 올리면 네트워크 지연과 NFS 락 동작 때문에 성능이 떨어지고 장애 위험도 커진다. DB는 EBS에 두고, EFS는 **여러 Pod가 함께 읽고 쓰는 파일**(업로드 파일, 공유 설정, CMS 미디어, ML 데이터셋 공유)에 쓴다.

## 그 외 Pod가 쓰는 스토리지

### emptyDir
Pod가 뜰 때 노드 디스크에 만들어지는 **빈 임시 폴더**다. 책상 위 메모지처럼 작업하는 동안만 쓰고, Pod가 삭제되면 같이 사라진다. 컨테이너가 재시작되는 정도로는 지워지지 않는다.

```yaml
volumes:
  - name: cache
    emptyDir:
      sizeLimit: 1Gi
```

`medium: Memory`로 두면 RAM 기반 tmpfs가 되어 빠르지만, 사용량이 **컨테이너 메모리 limit에 포함**되므로 OOMKilled 원인이 될 수 있다. 같은 Pod 안의 메인 컨테이너와 사이드카가 파일을 주고받는 용도로도 많이 쓴다.

### 인스턴스 스토어 (Instance Store)
일부 EC2 타입(i4i, m6id, c6gd 등 이름에 `d`가 붙은 타입)에 **물리적으로 붙어 있는 NVMe 디스크**다. EBS보다 훨씬 빠르지만 인스턴스를 중지하거나 종료하면 데이터가 사라진다. 재부팅으로는 지워지지 않는다. 노드 로컬 캐시나 임시 처리 공간처럼 잃어도 되는 데이터에만 쓴다.

### Amazon FSx
특정 용도에 맞춘 관리형 파일시스템 제품군이다. 전부 CSI 드라이버가 있어 PVC로 쓸 수 있다.

| 제품 | 용도 |
|------|------|
| FSx for Lustre | HPC, ML 학습처럼 대용량 데이터를 초고속으로 병렬 읽기. S3 버킷과 연동 가능 |
| FSx for NetApp ONTAP | 기존 사내 NetApp NAS를 그대로 옮길 때, 스냅샷·복제 등 엔터프라이즈 기능 |
| FSx for OpenZFS | 낮은 지연의 NFS가 필요할 때 |
| FSx for Windows File Server | Windows 컨테이너용 SMB 공유 |

### Amazon S3
파일시스템이 아니라 **오브젝트 스토리지**다. 폴더 구조처럼 보이지만 실제로는 키-값 저장소라서, 파일 일부만 수정하거나 이름을 바꾸는 동작이 없다. 대용량 파일, 백업, 로그 보관에 가장 저렴하다.

Pod에서는 보통 **AWS SDK로 직접 접근**한다. **Mountpoint for Amazon S3 CSI 드라이버**로 버킷을 볼륨처럼 마운트할 수도 있지만, 순차 읽기·새 파일 쓰기 위주이고 기존 파일 수정 같은 POSIX 기능은 제한적이다.

### ConfigMap / Secret 볼륨
쿠버네티스 오브젝트의 값을 **파일로 마운트**한다. 설정 파일이나 TLS 인증서를 컨테이너에 넣을 때 쓰며, 데이터 저장용이 아니다.

### hostPath
노드의 디렉터리를 Pod에 직접 연결한다. Pod가 다른 노드로 옮겨가면 데이터가 따라가지 않고, 노드 파일시스템에 접근하므로 보안 위험도 크다. 로그 수집 DaemonSet(Fluent Bit 등)처럼 **노드 자체의 파일을 읽어야 하는 경우**에만 쓴다.

## 한눈에 비교

| 종류 | 수명 | 공유 (여러 노드) | AZ 범위 | 성능 | 비용 기준 | 대표 용도 |
|------|------|------------------|---------|------|-----------|-----------|
| emptyDir | Pod와 같음 | X | 노드 | 노드 디스크 | 무료 (노드 디스크) | 캐시, 임시 파일 |
| 인스턴스 스토어 | 인스턴스 중지 시 삭제 | X | 노드 | 매우 빠름 | 인스턴스 가격에 포함 | 노드 로컬 캐시 |
| EBS | 영구 | X (RWO) | 단일 AZ | 빠름, 낮은 지연 | 프로비저닝 용량 | DB, StatefulSet |
| EFS | 영구 | O (RWX) | 리전 (멀티 AZ) | 중간, 지연 큼 | 사용 용량 | 공유 파일, 업로드 |
| FSx for Lustre | 영구 | O | 단일 AZ | 매우 높은 처리량 | 프로비저닝 용량 | ML 학습, HPC |
| S3 | 영구 | O | 리전 | 처리량 높음, 지연 큼 | 사용 용량 (가장 저렴) | 대용량 파일, 백업 |

EKS **Fargate**에서 뜨는 Pod는 노드가 AWS 관리 영역이라 EBS를 붙일 수 없다. 영구 볼륨이 필요하면 EFS를 써야 한다.

## 관련 문서
- [efs-csi-driver](./efs-csi-driver.md)
- [쿠버네티스 오브젝트](../../DevOps/kubernetes/쿠버네티스-오브젝트.md)
- [쿠버네티스 Pod](../../DevOps/kubernetes/쿠버네티스-Pod.md)
